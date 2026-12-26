// Testes do banco da VMob num Postgres embutido (PGlite), sem Docker.
// Simula o mínimo do Supabase (papéis, auth.users, auth.uid()), aplica as
// migrations em ordem e verifica as garantias de auditoria e as regras.
// Uso: cd supabase/tests && npm install && npm test
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, '..', 'migrations');

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  -- Mínimo do Realtime Authorization: realtime.messages com RLS, topic() e send().
  create schema realtime;
  create table realtime.messages (
    id bigserial primary key, topic text not null, extension text not null,
    payload jsonb, event text, private boolean, inserted_at timestamptz default now());
  alter table realtime.messages enable row level security;
  create function realtime.topic() returns text language sql stable as $$
    select nullif(current_setting('realtime.topic', true), '')
  $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true)
  returns void language sql as $$
    insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4)
  $$;
  grant usage on schema realtime to authenticated;
  grant select on realtime.messages to authenticated;
  grant execute on function realtime.topic() to authenticated;
`;

const db = new PGlite();
let passed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await db.exec('begin');
    await fn();
    passed++;
    console.log(`ok    ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FALHA ${name}\n      ${e.message}`);
  } finally {
    await db.exec('rollback');
  }
}

async function rows(sql, params) {
  return (await db.query(sql, params)).rows;
}

async function expectError(sql, pattern) {
  await db.exec('savepoint s');
  try {
    await db.exec(sql);
  } catch (e) {
    await db.exec('rollback to savepoint s');
    if (pattern && !pattern.test(e.message)) {
      throw new Error(`erro inesperado: ${e.message}`);
    }
    return;
  }
  await db.exec('rollback to savepoint s');
  throw new Error(`deveria ter falhado: ${sql}`);
}

async function asUser(uid, role = 'authenticated') {
  const claims = JSON.stringify({ sub: uid, role });
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
  await db.query(`select set_config('request.headers', $1, true)`,
    [JSON.stringify({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1', 'x-request-id': 'req-1' })]);
  await db.exec(`set local role ${role}`);
}

async function asAdmin() {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}

const P = '00000000-0000-0000-0000-00000000000a'; // passageiro
const D = '00000000-0000-0000-0000-00000000000b'; // motorista
const X = '00000000-0000-0000-0000-00000000000c'; // outro usuário
const S = '00000000-0000-0000-0000-00000000000d'; // equipe de suporte

async function seed() {
  await db.exec(`
    insert into auth.users (id) values ('${P}'), ('${D}'), ('${X}'), ('${S}');
    update public.profiles set kind = 'driver', city_id = 4, status = 'active', cpf = '12345678901'
     where id = '${D}';
    insert into public.staff (user_id, role) values ('${S}', 'support');
  `);
}

async function newRide(status = 'requested') {
  const [r] = await rows(`
    insert into public.rides (passenger_id, city_id, modal, quoted_price_cents,
      pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 1890, 'diurna', 'clock', now()) returning id`, [P]);
  const steps = ['accepted', 'in_progress', 'completed'];
  // Desde 23/11/2026 só motorista online e liberado aceita corrida.
  if (status !== 'requested') {
    await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
  }
  for (const s of steps.slice(0, steps.indexOf(status) + 1)) {
    await db.query(`update public.rides set status = $1, driver_id = $2 where id = $3`, [s, D, r.id]);
  }
  return r.id;
}

// ---------------------------------------------------------------------------
await db.exec(SUPABASE_STUB);
for (const file of readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
    console.log(`migration aplicada: ${file}`);
  } catch (e) {
    console.log(`FALHA na migration ${file}: ${e.message}`);
    process.exit(1);
  }
}

await test('cadastro no Auth cria perfil e é auditado', async () => {
  await seed();
  const [{ n }] = await rows(`select count(*)::int n from audit.log where table_name = 'profiles' and operation = 'INSERT'`);
  if (n !== 4) throw new Error(`esperava 4 inserções auditadas, veio ${n}`);
});

await test('dado pessoal é mascarado no log', async () => {
  await seed();
  const [r] = await rows(`select new_data ->> 'cpf' cpf, changed_columns from audit.log
    where table_name = 'profiles' and operation = 'UPDATE' and record_id = $1`, [D]);
  if (r.cpf !== '[dado pessoal]') throw new Error(`cpf vazou: ${r.cpf}`);
  if (!r.changed_columns.includes('cpf')) throw new Error('mudança de cpf não registrada');
});

await test('log grava ator, IP, request id e motivo', async () => {
  await seed();
  await asUser(P);
  await db.exec(`select set_config('vmob.audit_reason', 'atualização cadastral', true)`);
  await db.exec(`update public.profiles set full_name = 'Ana' where id = '${P}'`);
  await asAdmin();
  const [r] = await rows(`select actor_id, actor_role, host(client_ip) ip, request_id, reason
    from audit.log where table_name = 'profiles' and operation = 'UPDATE' and record_id = $1`, [P]);
  if (r.actor_id !== P || r.actor_role !== 'authenticated' || r.ip !== '203.0.113.7'
      || r.request_id !== 'req-1' || r.reason !== 'atualização cadastral') {
    throw new Error(JSON.stringify(r));
  }
});

await test('audit.log recusa UPDATE, DELETE e TRUNCATE, até do dono', async () => {
  await seed();
  await expectError(`update audit.log set actor_role = 'x'`, /somente inclusão/);
  await expectError(`delete from audit.log`, /somente inclusão/);
  await expectError(`truncate audit.log`, /somente inclusão/);
});

await test('app e service_role não leem nem escrevem no schema audit', async () => {
  await seed();
  await asUser(P);
  await expectError(`select * from audit.log`, /permission denied/);
  await expectError(`insert into audit.log (table_schema, table_name, operation) values ('x','y','EVENT')`, /permission denied/);
  await asAdmin();
  await db.exec('set local role service_role');
  await expectError(`select * from audit.log`, /permission denied/);
  await db.exec(`select audit.log_event('suporte_acessou_perfil', '{"ticket": 9}', '${P}')`);
});

await test('auditor lê e verifica, mas não altera', async () => {
  await seed();
  await db.exec('select audit.seal()');
  await db.exec('set local role vmob_auditor');
  await rows('select count(*) from audit.log');
  const broken = await rows('select * from audit.verify_chain()');
  if (broken.length) throw new Error(JSON.stringify(broken));
  await expectError(`insert into audit.checkpoints (seal_seq, row_hash) values (999, '\\x00')`, /permission denied/);
});

await test('selo encadeia e verify_chain fica limpo', async () => {
  await seed();
  const [{ seal }] = await rows('select audit.seal() seal');
  if (seal < 5) throw new Error(`selou só ${seal}`);
  await newRide('completed');
  await db.exec('select audit.seal()');
  const broken = await rows('select * from audit.verify_chain()');
  if (broken.length) throw new Error(JSON.stringify(broken));
  const [{ n }] = await rows('select count(*)::int n from audit.checkpoints');
  if (n !== 2) throw new Error(`esperava 2 checkpoints, veio ${n}`);
});

await test('adulteração com triggers desligados é detectada', async () => {
  await seed();
  await db.exec('select audit.seal()');
  // Simula um superusuário mal-intencionado que desliga a proteção.
  await db.exec(`alter table audit.log disable trigger protect_log_rows`);
  await db.exec(`update audit.log set actor_role = 'forjado' where seal_seq = 2`);
  await db.exec(`alter table audit.log enable trigger protect_log_rows`);
  const broken = await rows('select * from audit.verify_chain()');
  if (!broken.some(b => b.seal_seq === '2' || b.seal_seq === 2)) {
    throw new Error(`não detectou: ${JSON.stringify(broken)}`);
  }
});

await test('remoção de linha selada é detectada', async () => {
  await seed();
  await db.exec('select audit.seal()');
  await db.exec(`alter table audit.log disable trigger protect_log_rows`);
  await db.exec(`delete from audit.log where seal_seq = 3`);
  await db.exec(`alter table audit.log enable trigger protect_log_rows`);
  const broken = await rows('select * from audit.verify_chain()');
  if (!broken.some(b => /ausente/.test(b.problem))) throw new Error(JSON.stringify(broken));
});

await test('preço fechado não muda depois de gravado', async () => {
  await seed();
  const id = await newRide();
  await expectError(`update public.rides set quoted_price_cents = 999 where id = '${id}'`, /preço fechado/);
});

await test('transição de status inválida é recusada', async () => {
  await seed();
  const id = await newRide();
  await expectError(`update public.rides set status = 'completed' where id = '${id}'`, /transição/);
  await expectError(`update public.rides set status = 'cancelled' where id = '${id}'`, /motivo/);
});

await test('corrida não pode ser apagada', async () => {
  await seed();
  const id = await newRide();
  await expectError(`delete from public.rides where id = '${id}'`, /somente inclusão/);
});

await test('jornada usa relógio do servidor e é somente inclusão', async () => {
  await seed();
  await db.exec(`insert into public.shift_events (partner_id, status, occurred_at)
    values ('${D}', 'online', '2001-01-01')`);
  const [r] = await rows(`select occurred_at from public.shift_events where partner_id = $1`, [D]);
  if (new Date(r.occurred_at).getFullYear() < 2020) throw new Error('aceitou horário do cliente');
  await expectError(`delete from public.shift_events`, /somente inclusão/);
});

await test('teto de motoristas por cidade é imposto', async () => {
  await seed();
  await db.exec(`update public.cities set car_quota = 1 where id = 4`);
  await expectError(`update public.profiles set kind = 'driver', city_id = 4, status = 'active' where id = '${X}'`, /cota/);
});

await test('teto geral de motoristas é imposto', async () => {
  await seed();
  await db.exec(`update public.platform_limits set max_active = 1 where partner_kind = 'driver'`);
  await expectError(`update public.profiles set kind = 'driver', city_id = 3, status = 'active' where id = '${X}'`, /teto/);
});

await test('RLS: usuário só vê as próprias corridas e perfil', async () => {
  await seed();
  await newRide();
  await asUser(X);
  const [{ n }] = await rows('select count(*)::int n from public.rides');
  const [{ m }] = await rows('select count(*)::int m from public.profiles');
  if (n !== 0 || m !== 1) throw new Error(`viu ${n} corridas e ${m} perfis`);
  await asAdmin();
  await asUser(P);
  const [{ k }] = await rows('select count(*)::int k from public.rides');
  if (k !== 1) throw new Error(`passageiro viu ${k} corridas`);
});

await test('RLS: usuário não muda o próprio status nem o tipo', async () => {
  await seed();
  await asUser(P);
  await expectError(`update public.profiles set status = 'active' where id = '${P}'`, /permission denied/);
  await expectError(`update public.profiles set kind = 'driver' where id = '${P}'`, /permission denied/);
});

await test('RLS: suporte vê perfis, usuário comum não vê a equipe', async () => {
  await seed();
  await asUser(S);
  const [{ n }] = await rows('select count(*)::int n from public.profiles');
  if (n !== 4) throw new Error(`suporte viu ${n} perfis`);
  await asAdmin();
  await asUser(P);
  const [{ m }] = await rows('select count(*)::int m from public.staff');
  if (m !== 0) throw new Error(`usuário viu ${m} linhas da equipe`);
});

await test('avaliação só depois de corrida concluída e entre participantes', async () => {
  await seed();
  const open = await newRide('accepted');
  const done = await newRide('completed');
  await asUser(P);
  await expectError(`insert into public.ratings (ride_id, author_id, target_id, stars, tags)
    values ('${open}', '${P}', '${D}', 5, '{}')`, /row-level security/);
  await expectError(`insert into public.ratings (ride_id, author_id, target_id, stars)
    values ('${done}', '${P}', '${D}', 2)`, /ratings_low_needs_reason/);
  await db.exec(`insert into public.ratings (ride_id, author_id, target_id, stars, tags)
    values ('${done}', '${P}', '${D}', 5, '{"Boa condução"}')`);
  await asAdmin();
  await asUser(D);
  const [{ n }] = await rows('select count(*)::int n from public.ratings');
  if (n !== 0) throw new Error('motorista viu a nota antes da hora');
});

await test('bloqueio é silencioso para o bloqueado', async () => {
  await seed();
  await asUser(P);
  await db.exec(`insert into public.user_blocks (blocker_id, blocked_id) values ('${P}', '${D}')`);
  await asAdmin();
  await asUser(D);
  const [{ n }] = await rows('select count(*)::int n from public.user_blocks');
  if (n !== 0) throw new Error('bloqueado viu o bloqueio');
});

// ---------------------------------------------------------------------------
// Bloqueio de cidades (migration 20261122000100)
// ---------------------------------------------------------------------------
const O = '00000000-0000-0000-0000-00000000000e'; // equipe de operações

await test('as sete cidades existem e só Taubaté começa liberada', async () => {
  const todas = await rows('select id, active from public.cities order by id');
  if (todas.length !== 7) throw new Error(`esperava 7 cidades, veio ${todas.length}`);
  const liberadas = todas.filter(c => c.active).map(c => c.id);
  if (liberadas.join() !== '4') throw new Error(`liberadas: ${liberadas.join()}`);
});

await test('corrida em cidade bloqueada é recusada pelo servidor', async () => {
  await seed();
  await expectError(`insert into public.rides (passenger_id, city_id, modal) values ('${P}', 1, 'car')`,
    /bloqueada/);
  await db.exec(`insert into public.rides (passenger_id, city_id, modal) values ('${P}', 4, 'car')`);
});

await test('parceiro de cidade bloqueada não fica online, mas pode ficar offline', async () => {
  await seed();
  // Cadastro e aprovação continuam valendo em cidade bloqueada.
  await db.exec(`update public.profiles set kind = 'driver', city_id = 1, status = 'active' where id = '${X}'`);
  await expectError(`insert into public.shift_events (partner_id, status) values ('${X}', 'online')`, /bloqueada/);
  await db.exec(`insert into public.shift_events (partner_id, status) values ('${X}', 'offline')`);
});

await test('só admin ou ops libera cidade, com motivo auditado', async () => {
  await seed();
  await db.exec(`insert into auth.users (id) values ('${O}');
                 insert into public.staff (user_id, role) values ('${O}', 'ops')`);

  await asUser(P);
  await expectError(`select public.set_city_active(1::smallint, true, 'teste')`, /admin ou ops/);
  await asAdmin();
  await asUser(S); // suporte não tem esse poder
  await expectError(`select public.set_city_active(1::smallint, true, 'teste')`, /admin ou ops/);
  await asAdmin();

  await asUser(O);
  await expectError(`select public.set_city_active(1::smallint, true, '  ')`, /exige motivo/);
  await expectError(`select public.set_city_active(99::smallint, true, 'cidade inexistente')`, /não existe/);
  await db.exec(`select public.set_city_active(1::smallint, true, 'liberação de Jacareí')`);
  await asAdmin();

  const [c] = await rows('select active from public.cities where id = 1');
  if (!c.active) throw new Error('Jacareí não foi liberada');
  const [log] = await rows(`select actor_id, reason from audit.log
    where table_name = 'cities' and operation = 'UPDATE' and record_id = '1'
    order by id desc limit 1`);
  if (!log || log.actor_id !== O || log.reason !== 'liberação de Jacareí') {
    throw new Error(`auditoria incompleta: ${JSON.stringify(log)}`);
  }
  await db.exec(`insert into public.rides (passenger_id, city_id, modal) values ('${P}', 1, 'car')`);
});

await test('bloquear de novo para a operação na hora', async () => {
  await seed();
  await db.exec(`insert into auth.users (id) values ('${O}');
                 insert into public.staff (user_id, role) values ('${O}', 'admin')`);
  await asUser(O);
  await db.exec(`select public.set_city_active(4::smallint, false, 'pausa do piloto')`);
  await asAdmin();
  await expectError(`insert into public.rides (passenger_id, city_id, modal) values ('${P}', 4, 'car')`,
    /bloqueada/);
  await expectError(`insert into public.shift_events (partner_id, status) values ('${D}', 'online')`, /bloqueada/);
});

await test('visitante sem login não alcança o dispositivo de bloqueio', async () => {
  await seed();
  await asUser(null, 'anon');
  await expectError(`select public.set_city_active(1::smallint, true, 'x')`, /permission denied/);
});

// ---------------------------------------------------------------------------
// Cadastro do motorista (migration 20261122000200)
// ---------------------------------------------------------------------------
const CPF_OK = '52998224725';
const CPF_OK_2 = '11144477735';

async function fichaCompleta(uid, extra = '') {
  await db.exec(`insert into public.driver_applications (partner_id, full_name, cpf, phone, city_id,
      cnh_number, cnh_category, cnh_expires_on, cnh_paid_activity, cnh_file,
      vehicle_plate, vehicle_model, vehicle_color, vehicle_year, vehicle_has_ac, vehicle_four_doors,
      crlv_file, background_file)
    values ('${uid}', 'Maria Souza', '${CPF_OK}', '+5512991234567', 4,
      '12345678901', 'B', current_date + 365, true, '${uid}/cnh.jpg',
      'ABC1D23', 'Onix', 'Prata', 2021, true, true, '${uid}/crlv.pdf', '${uid}/antecedentes.pdf') ${extra}`);
}

async function equipe(role) {
  await db.exec(`insert into auth.users (id) values ('${O}');
                 insert into public.staff (user_id, role) values ('${O}', '${role}')`);
}

await test('cadastro: motorista cria a própria ficha e só ela aparece para ele', async () => {
  await seed();
  await asUser(X);
  await db.exec(`insert into public.driver_applications (partner_id, full_name) values ('${X}', 'Maria Souza')`);
  await expectError(`insert into public.driver_applications (partner_id) values ('${P}')`, /row-level security/);
  await asAdmin();
  await asUser(P);
  const [{ n }] = await rows('select count(*)::int n from public.driver_applications');
  if (n !== 0) throw new Error(`outro usuário viu ${n} fichas`);
});

await test('cadastro: CPF, placa, celular e pasta do documento são validados', async () => {
  await seed();
  await asUser(X);
  await db.exec(`insert into public.driver_applications (partner_id) values ('${X}')`);
  await expectError(`update public.driver_applications set cpf = '12345678900' where partner_id = '${X}'`, /cpf/);
  await expectError(`update public.driver_applications set cpf = '11111111111' where partner_id = '${X}'`, /cpf/);
  await db.exec(`update public.driver_applications set cpf = '${CPF_OK}' where partner_id = '${X}'`);
  await expectError(`update public.driver_applications set vehicle_plate = 'AB-1234' where partner_id = '${X}'`, /plate/);
  await db.exec(`update public.driver_applications set vehicle_plate = 'ABC1D23' where partner_id = '${X}'`);
  await db.exec(`update public.driver_applications set vehicle_plate = 'ABC1234' where partner_id = '${X}'`);
  await expectError(`update public.driver_applications set phone = '12991234567' where partner_id = '${X}'`, /phone/);
  await expectError(`update public.driver_applications set cnh_file = '${P}/cnh.jpg' where partner_id = '${X}'`, /pasta/);
});

await test('cadastro: motorista não muda o status nem a análise direto', async () => {
  await seed();
  await asUser(X);
  await db.exec(`insert into public.driver_applications (partner_id) values ('${X}')`);
  await expectError(`update public.driver_applications set status = 'approved' where partner_id = '${X}'`, /permission denied/);
  await expectError(`update public.driver_applications set reviewed_by = '${X}' where partner_id = '${X}'`, /permission denied/);
});

await test('cadastro: envio incompleto, sem EAR ou com CNH vencida é recusado', async () => {
  await seed();
  await asUser(X);
  await db.exec(`insert into public.driver_applications (partner_id, full_name) values ('${X}', 'Maria Souza')`);
  await expectError(`select public.submit_driver_application()`, /incompleto: CPF, celular, cidade, CNH, veículo, antecedentes/);
  await asAdmin();
  await db.exec(`delete from public.driver_applications where partner_id = '${X}'`);
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`update public.driver_applications set cnh_paid_activity = false where partner_id = '${X}'`);
  await expectError(`select public.submit_driver_application()`, /atividade remunerada/);
  await db.exec(`update public.driver_applications set cnh_paid_activity = true, cnh_expires_on = current_date - 1
    where partner_id = '${X}'`);
  await expectError(`select public.submit_driver_application()`, /vencida/);
});

await test('cadastro: carro com mais de 15 anos, sem ar ou sem 4 portas é recusado', async () => {
  await seed();
  const ano = Number((await rows(`select extract(year from now() at time zone 'America/Sao_Paulo')::int a`))[0].a);
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`update public.driver_applications set vehicle_year = ${ano - 16} where partner_id = '${X}'`);
  await expectError(`select public.submit_driver_application()`, /no máximo 15 anos/);
  await db.exec(`update public.driver_applications set vehicle_year = ${ano - 15}, vehicle_has_ac = false where partner_id = '${X}'`);
  await expectError(`select public.submit_driver_application()`, /ar-condicionado/);
  await db.exec(`update public.driver_applications set vehicle_has_ac = true, vehicle_four_doors = null where partner_id = '${X}'`);
  await expectError(`select public.submit_driver_application()`, /4 portas/);
  // Com 15 anos exatos, ar e 4 portas, passa.
  await db.exec(`update public.driver_applications set vehicle_four_doors = true where partner_id = '${X}'`);
  await db.exec(`select public.submit_driver_application()`);
  // Na aprovação a regra vale de novo: carro que passou de 15 anos é barrado.
  await asAdmin();
  await db.exec(`alter table public.driver_applications disable trigger driver_applications_veiculo;
                 update public.driver_applications set vehicle_year = ${ano - 20} where partner_id = '${X}';
                 alter table public.driver_applications enable trigger driver_applications_veiculo`);
  await equipe('ops');
  await asUser(O);
  await expectError(`select public.review_driver_application('${X}', true)`, /no máximo 15 anos/);
  // Recusar continua possível.
  await db.exec(`select public.review_driver_application('${X}', false, 'Carro acima de 15 anos')`);
});

await test('cadastro: ficha enviada fica travada para o motorista', async () => {
  await seed();
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`select public.submit_driver_application()`);
  const r = await db.query(`update public.driver_applications set full_name = 'Outro Nome' where partner_id = $1`, [X]);
  if (r.affectedRows !== 0) throw new Error('editou ficha já enviada');
  await expectError(`select public.submit_driver_application()`, /já foi enviada/);
});

await test('cadastro: recusa exige motivo e devolve a ficha para correção', async () => {
  await seed();
  await equipe('ops');
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`select public.submit_driver_application()`);
  await asAdmin();

  await asUser(S); // suporte não analisa
  await expectError(`select public.review_driver_application('${X}', false, 'x')`, /ops ou admin/);
  await asAdmin();

  await asUser(O);
  await expectError(`select public.review_driver_application('${X}', false, '  ')`, /exige motivo/);
  await db.exec(`select public.review_driver_application('${X}', false, 'Foto da CNH ilegível')`);
  await asAdmin();

  await asUser(X);
  const [f] = await rows('select status, review_note from public.driver_applications');
  if (f.status !== 'rejected' || f.review_note !== 'Foto da CNH ilegível') throw new Error(JSON.stringify(f));
  await db.exec(`update public.driver_applications set cnh_file = '${X}/cnh-nova.jpg' where partner_id = '${X}'`);
  const [g] = await rows('select status from public.driver_applications');
  if (g.status !== 'draft') throw new Error(`depois de corrigir ficou ${g.status}`);
  await db.exec(`select public.submit_driver_application()`);
});

await test('cadastro: aprovação ativa o motorista e é auditada sem expor dado pessoal', async () => {
  await seed();
  await equipe('admin');
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`select public.submit_driver_application()`);
  await asAdmin();
  await asUser(O);
  await db.exec(`select public.review_driver_application('${X}', true)`);
  await asAdmin();

  const [p] = await rows(`select kind, status, city_id, cpf, full_name, approved_at from public.profiles where id = $1`, [X]);
  if (p.kind !== 'driver' || p.status !== 'active' || p.city_id !== 4 || p.cpf !== CPF_OK || !p.approved_at) {
    throw new Error(JSON.stringify(p));
  }
  const logs = await rows(`select new_data ->> 'cpf' cpf, reason, actor_id from audit.log
    where table_name = 'driver_applications' and record_id = $1 and operation = 'UPDATE'
    order by id desc limit 1`, [X]);
  if (!logs.length || logs[0].cpf !== '[dado pessoal]' || logs[0].actor_id !== O
      || logs[0].reason !== 'cadastro de motorista aprovado') {
    throw new Error(JSON.stringify(logs));
  }
});

await test('cadastro: aprovação respeita a cota de motoristas da cidade', async () => {
  await seed();
  await equipe('ops');
  await db.exec(`update public.cities set car_quota = 1 where id = 4`); // D já ocupa a vaga
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`select public.submit_driver_application()`);
  await asAdmin();
  await asUser(O);
  await expectError(`select public.review_driver_application('${X}', true)`, /cota/);
});

await test('cadastro: cidade bloqueada aceita cadastro; CPF e placa não se repetem', async () => {
  await seed();
  await asUser(X);
  await fichaCompleta(X);
  await db.exec(`update public.driver_applications set city_id = 1 where partner_id = '${X}'`); // Jacareí, bloqueada
  await db.exec(`select public.submit_driver_application()`);
  await asAdmin();
  await asUser(P);
  await expectError(`insert into public.driver_applications (partner_id, cpf) values ('${P}', '${CPF_OK}')`, /duplicate key/);
  await expectError(`insert into public.driver_applications (partner_id, cpf, vehicle_plate)
    values ('${P}', '${CPF_OK_2}', 'ABC1D23')`, /duplicate key/);
});

await test('cadastro: visitante sem login não alcança fichas nem funções', async () => {
  await seed();
  await asUser(null, 'anon');
  await expectError(`select * from public.driver_applications`, /permission denied/);
  await expectError(`select public.submit_driver_application()`, /permission denied/);
  await expectError(`select public.review_driver_application('${X}', true)`, /permission denied/);
});

// ---------------------------------------------------------------------------
// Jornada e ganhos (PRD cap. 5, 23/11/2026)
// ---------------------------------------------------------------------------

// Grava eventos de jornada em horários do passado. Só nos testes: o relógio do
// servidor é desligado dentro da transação, que é desfeita no fim do teste.
async function jornada(eventos) {
  await db.exec('alter table public.shift_events disable trigger shift_events_clock');
  for (const [status, quando] of eventos) {
    await db.query(`insert into public.shift_events (partner_id, status, occurred_at) values ($1, $2, ${quando})`, [D, status]);
  }
  await db.exec('alter table public.shift_events enable trigger shift_events_clock');
}

async function situacao(quando = 'clock_timestamp()') {
  const [j] = await rows(`select * from private.jornada_em($1, ${quando})`, [D]);
  return j;
}

async function mesmoInstante(a, b) {
  const [{ ok }] = await rows(`select $1::timestamptz = ${b} as ok`, [a]);
  return ok;
}

await test('jornada: soma Online e Em corrida nas últimas 24 horas', async () => {
  await seed();
  await jornada([
    ['online',  "now() - interval '5 hours'"],
    ['on_ride', "now() - interval '4 hours'"],
    ['online',  "now() - interval '3 hours'"],
    ['offline', "now() - interval '2 hours'"],
  ]);
  const j = await situacao('now()');
  if (j.segundos_24h !== 3 * 3600) throw new Error(`somou ${j.segundos_24h}s`);
  if (j.bloqueio !== 'nenhum' || j.status !== 'offline') throw new Error(JSON.stringify(j));
});

await test('jornada: com 12 horas em 24 o motorista não volta online até liberar', async () => {
  await seed();
  await jornada([
    ['online',  "now() - interval '12 hours 30 minutes'"],
    ['offline', "now() - interval '10 minutes'"],
  ]);
  const j = await situacao('now()');
  if (j.bloqueio === 'nenhum') throw new Error('não bloqueou');
  const [{ ok }] = await rows(`select $1::timestamptz > now() + interval '11 hours' as ok`, [j.liberado_em]);
  if (!ok) throw new Error(`liberação cedo demais: ${j.liberado_em}`);
  await expectError(`insert into public.shift_events (partner_id, status) values ('${D}', 'online')`, /jornada/);
  await db.exec(`insert into public.shift_events (partner_id, status) values ('${D}', 'offline')`);
});

await test('jornada: o robô das 12 horas tira o real do ar e deixa o fictício (@vmob.invalid) online', async () => {
  await seed();
  await jornada([['online', "now() - interval '13 hours'"]]);
  await db.query(`update auth.users set email = 'motorista.teste9@vmob.invalid' where id = $1`, [X]);
  await db.query(`update public.profiles set kind = 'driver', city_id = 4, status = 'active' where id = $1`, [X]);
  await db.exec('alter table public.shift_events disable trigger shift_events_clock');
  await db.query(`insert into public.shift_events (partner_id, status, occurred_at) values ($1, 'online', now() - interval '13 hours')`, [X]);
  await db.exec('alter table public.shift_events enable trigger shift_events_clock');
  await rows('select private.encerrar_jornadas_excedidas()');
  const status = async (id) => (await rows('select private.status_do_parceiro($1) s', [id]))[0].s;
  if ((await status(D)) !== 'offline') throw new Error('motorista real continuou online depois de 12 horas');
  if ((await status(X)) !== 'online') throw new Error('motorista fictício saiu do ar');
});

await test('jornada: corrida aceita cancelada pelo passageiro devolve o motorista para Online', async () => {
  await seed();
  const id = await newRide('accepted');
  // Como faz aceitar_corrida: o motorista passa a Em corrida.
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'on_ride')`, [D]);
  const status = async () => (await rows('select private.status_do_parceiro($1) s', [D]))[0].s;
  if ((await status()) !== 'on_ride') throw new Error(`antes do cancelamento: ${await status()}`);
  await db.query(`update public.rides set status = 'cancelled', cancelled_by = 'passenger', cancel_reason = 'passageiro: teste' where id = $1`, [id]);
  if ((await status()) !== 'online') throw new Error(`motorista ficou ${await status()}`);
});

await test('jornada: descanso de 11 horas e janela de 24 horas liberam no horário certo', async () => {
  await seed();
  await jornada([
    ['online',  "timestamptz '2026-11-20 06:00-03'"],
    ['offline', "timestamptz '2026-11-20 18:00-03'"],
  ]);
  const antes = await situacao("timestamptz '2026-11-21 05:00-03'");
  if (antes.bloqueio === 'nenhum') throw new Error('liberou com 11 h de descanso e 12 h na janela');
  if (!(await mesmoInstante(antes.liberado_em, "timestamptz '2026-11-21 06:00:01-03'"))) {
    throw new Error(`horário de liberação errado: ${antes.liberado_em}`);
  }
  const depois = await situacao("timestamptz '2026-11-21 06:00:02-03'");
  if (depois.bloqueio !== 'nenhum') throw new Error(JSON.stringify(depois));
});

await test('jornada: corrida que estoura as 12 horas termina e o motorista sai do ar', async () => {
  await seed();
  await jornada([
    ['online',  "now() - interval '13 hours'"],
    ['on_ride', "now() - interval '1 hour 30 minutes'"],
  ]);
  await db.exec(`insert into public.shift_events (partner_id, status) values ('${D}', 'online')`);
  const [u] = await rows(`select status, source from public.shift_events where partner_id = $1
    order by occurred_at desc, id desc limit 1`, [D]);
  if (u.status !== 'offline' || u.source !== 'system_fatigue') throw new Error(JSON.stringify(u));
});

await test('jornada: avisos de 10 horas e de 11h30', async () => {
  await seed();
  await jornada([['online', "now() - interval '10 hours 15 minutes'"]]);
  let j = await situacao('now()');
  if (!j.alertas.includes('dez_horas')) throw new Error(JSON.stringify(j.alertas));
  j = await situacao("now() + interval '1 hour 20 minutes'");
  if (!j.alertas.includes('onze_e_meia')) throw new Error(JSON.stringify(j.alertas));
});

await test('folga: depois de 6 dias seguidos o Ficar online trava por 24 horas', async () => {
  await seed();
  const dias = ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'];
  for (const d of dias) {
    await jornada([
      ['online',  `timestamptz '${d} 08:00-03'`],
      ['offline', `timestamptz '${d} 18:00-03'`],
    ]);
    await db.query(`insert into public.rides (passenger_id, driver_id, city_id, modal, status, finished_at)
      values ($1, $2, 4, 'car', 'completed', $3::timestamptz)`, [P, D, `${d} 12:00-03`]);
  }
  const quinto = await situacao("timestamptz '2026-11-19 19:00-03'");
  if (!quinto.alertas.includes('programar_folga')) throw new Error(`sem aviso no 5º dia: ${JSON.stringify(quinto)}`);

  const travado = await situacao("timestamptz '2026-11-21 07:00-03'");
  if (travado.bloqueio !== 'folga' || travado.dias_seguidos !== 6) throw new Error(JSON.stringify(travado));
  if (!(await mesmoInstante(travado.liberado_em, "timestamptz '2026-11-21 18:00-03'"))) {
    throw new Error(`liberação errada: ${travado.liberado_em}`);
  }

  const livre = await situacao("timestamptz '2026-11-21 18:00:01-03'");
  if (livre.bloqueio !== 'nenhum' || livre.dias_seguidos !== 0) throw new Error(JSON.stringify(livre));
});

await test('aceite: só motorista online e liberado aceita corrida', async () => {
  await seed();
  const [r] = await rows(`
    insert into public.rides (passenger_id, city_id, modal, quoted_price_cents, pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 1380, 'diurna', 'clock', now()) returning id`, [P]);
  await expectError(`update public.rides set status = 'accepted', driver_id = '${D}' where id = '${r.id}'`, /online/);

  await jornada([['online', "now() - interval '12 hours 5 minutes'"]]);
  await expectError(`update public.rides set status = 'accepted', driver_id = '${D}' where id = '${r.id}'`, /jornada/);
});

await test('tarefa periódica tira do ar quem passou de 12 horas online', async () => {
  await seed();
  await jornada([['online', "now() - interval '12 hours 5 minutes'"]]);
  const [{ n }] = await rows(`select private.encerrar_jornadas_excedidas() as n`);
  if (n !== 1) throw new Error(`encerrou ${n}`);
  const [u] = await rows(`select status, source from public.shift_events where partner_id = $1
    order by occurred_at desc, id desc limit 1`, [D]);
  if (u.status !== 'offline' || u.source !== 'system_fatigue') throw new Error(JSON.stringify(u));
});

await test('jornada e ganhos: motorista vê só os dele; visitante não alcança', async () => {
  await seed();
  await db.query(`insert into public.rides (passenger_id, driver_id, city_id, modal, status, quoted_price_cents,
      pricing_band, pricing_reason, quoted_at, finished_at)
    values ($1, $2, 4, 'car', 'completed', 1380, 'diurna', 'clock', now(), clock_timestamp())`, [P, D]);
  await asUser(D);
  const [{ j }] = await rows(`select public.minha_jornada() as j`);
  if (j.limite_segundos !== 43200 || !('liberado_em' in j)) throw new Error(JSON.stringify(j));
  const [{ g }] = await rows(`select public.meus_ganhos() as g`);
  if (g.hoje.corridas !== 1 || g.hoje.valor_cents !== 1380) throw new Error(JSON.stringify(g));
  await expectError(`select * from private.jornada_em('${X}', now())`, /permission denied/);
  await asUser(X);
  const [{ g: outro }] = await rows(`select public.meus_ganhos() as g`);
  if (outro.hoje.corridas !== 0) throw new Error('viu corrida de outro motorista');
  await asUser(null, 'anon');
  await expectError(`select public.minha_jornada()`, /permission denied/);
  await expectError(`select public.meus_ganhos()`, /permission denied/);
});

// ---------------------------------------------------------------------------
// Pedido de corrida do passageiro (23/11/2026)
// ---------------------------------------------------------------------------

// Centro de Taubaté e um destino a uns 3 km em linha reta.
const ORIGEM = [-23.0262, -45.5557];
const DESTINO = [-23.0010, -45.5400];

async function cadastrarPassageiro() {
  await db.exec(`update public.profiles set full_name = 'Maria Souza', phone = '+5512991234567',
    birth_date = '1990-05-20', city_id = 4 where id = '${P}'`);
}

// 75% com o meio centavo no par, como o VMob Pay divide (contrato, seção 8).
function parteDoMotorista(cents) {
  const resto = (cents * 3) % 4;
  const base = Math.floor((cents * 3) / 4);
  return base + (resto === 3 ? 1 : resto === 2 ? base % 2 : 0);
}

function pedido(km = 4, min = 10, cidade = 'Taubaté', forma = null) {
  return `select public.pedir_corrida(${ORIGEM[0]}, ${ORIGEM[1]}, 'Praça Dom Epaminondas',
    ${DESTINO[0]}, ${DESTINO[1]}, 'Rodoviária', ${km}, ${min}, '${cidade}'${forma ? `, '${forma}'` : ''}) as id`;
}

await test('preço: R$ 1,70 por km fora da madrugada e R$ 1,90 na madrugada', async () => {
  await seed();
  const casos = [
    ['2026-11-23 10:00-03', 'padrao', 6 * 170 + 12 * 35],
    ['2026-11-23 07:30-03', 'padrao', 6 * 170 + 12 * 35],
    ['2026-11-23 18:59-03', 'padrao', 6 * 170 + 12 * 35],
    ['2026-11-23 05:00-03', 'padrao', 6 * 170 + 12 * 35],
    ['2026-11-23 00:00-03', 'madrugada', 6 * 190 + 12 * 35],
    ['2026-11-23 04:59-03', 'madrugada', 6 * 190 + 12 * 35],
  ];
  for (const [quando, faixa, preco] of casos) {
    const [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, $1::timestamptz)`, [quando]);
    if (c.faixa !== faixa || c.preco_cents !== preco) throw new Error(`${quando}: ${JSON.stringify(c)}`);
  }
});

await test('preço: rota implausível é recusada', async () => {
  await seed();
  await expectError(`select * from private.cotacao(-23.0262, -45.5557, -23.0010, -45.5400, 1, 10, now())`, /rota inválida/);
  await expectError(`select * from private.cotacao(-23.0262, -45.5557, -23.0010, -45.5400, 4, 1, now())`, /tempo/);
  await expectError(`select * from private.cotacao(-23.0262, -45.5557, -23.0263, -45.5558, 1, 3, now())`, /muito perto/);
});

await test('pedido: exige cadastro, uma corrida por vez e cidade liberada', async () => {
  await seed();
  await asUser(P);
  await expectError(pedido(), /cadastro/);
  await asAdmin();
  await cadastrarPassageiro();
  await asUser(P);
  await expectError(pedido(4, 10, 'Jacareí'), /bloqueada/);
  await expectError(pedido(4, 10, 'Ubatuba'), /fora das cidades/);
  const [{ id }] = await rows(pedido());
  const [r] = await rows(`select status, quoted_price_cents, pricing_band, origin_label from public.rides where id = $1`, [id]);
  if (r.status !== 'requested' || !r.quoted_price_cents || !r.origin_label) throw new Error(JSON.stringify(r));
  await expectError(pedido(), /em andamento/);
});

await test('pedido: passageiro não escreve corrida direto nem muda o preço', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  await expectError(`insert into public.rides (passenger_id, city_id, modal) values ('${P}', 4, 'car')`, /permission denied/);
  const [{ id }] = await rows(pedido());
  await expectError(`update public.rides set quoted_price_cents = 1 where id = '${id}'`, /permission denied/);
});

await test('cancelamento: só o passageiro da corrida, com motivo', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido());
  await expectError(`select public.cancelar_corrida('${id}', ' ')`, /motivo/);
  await asUser(X);
  await expectError(`select public.cancelar_corrida('${id}', 'teste')`, /não encontrada/);
  await asUser(P);
  await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
  const [r] = await rows(`select status, cancel_reason from public.rides where id = $1`, [id]);
  if (r.status !== 'cancelled' || !r.cancel_reason.includes('Mudei')) throw new Error(JSON.stringify(r));
});

await test('acompanhamento: passageiro vê só o primeiro nome e o veículo do motorista', async () => {
  await seed();
  await cadastrarPassageiro();
  await db.exec(`update public.profiles set full_name = 'João Pereira da Silva' where id = '${D}'`);
  await db.exec(`insert into public.driver_applications (partner_id, vehicle_model, vehicle_color, vehicle_plate)
                 values ('${D}', 'Chevrolet Onix', 'Prata', 'ABC1D23')`);
  await asUser(P);
  const [{ id }] = await rows(pedido());
  await asAdmin();
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
  await db.query(`update public.rides set status = 'accepted', driver_id = $1 where id = $2`, [D, id]);
  await asUser(P);
  const [{ atual }] = await rows(`select public.minha_corrida_atual() as atual`);
  if (atual !== id) throw new Error('corrida atual errada');
  const [{ c }] = await rows(`select public.minha_corrida($1) as c`, [id]);
  if (c.status !== 'accepted' || c.motorista.nome !== 'João' || c.motorista.placa !== 'ABC1D23') throw new Error(JSON.stringify(c));
  if (JSON.stringify(c).includes('Silva') || JSON.stringify(c).includes('+55')) throw new Error('expôs dado do motorista');
  await asUser(X);
  await expectError(`select public.minha_corrida('${id}')`, /não encontrada/);
  await asUser(null, 'anon');
  await expectError(`select public.minha_corrida('${id}')`, /permission denied/);
  await expectError(pedido(), /permission denied/);
});

await test('pedido: endereço e coordenadas são mascarados na auditoria', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  await rows(pedido());
  await asAdmin();
  const [l] = await rows(`select new_data::text as t from audit.log where table_name = 'rides' and operation = 'INSERT' order by id desc limit 1`);
  if (!l || l.t.includes('Epaminondas') || l.t.includes('-23.0262')) throw new Error(`log expôs a localização: ${l && l.t}`);
});

await test('preço: acima de 15 km a corrida inteira sai a R$ 1,80 por km', async () => {
  await seed();
  const casos = [
    // [km, min, faixa, preço]
    [15, 20, 'padrao', 15 * 170 + 20 * 35],
    [17.5, 24, 'longa', 17.5 * 180 + 24 * 35],
    [20, 25, 'longa', 20 * 180 + 25 * 35],
  ];
  for (const [km, min, faixa, preco] of casos) {
    // Pindamonhangaba até a rodoviária de Taubaté: uns 14 km em linha reta.
    const [c] = await rows(`select * from private.cotacao(-22.9246, -45.4613, -23.0285, -45.5480, $1, $2, '2026-11-23 14:00-03')`, [km, min]);
    if (c.faixa !== faixa || c.preco_cents !== preco) throw new Error(`${km} km: ${JSON.stringify(c)}`);
  }
});

await test('privacidade: titular pede cópia e exclusão; só o encarregado resolve', async () => {
  await seed();
  await db.exec(`insert into public.staff (user_id, role) values ('${X}', 'dpo')`);
  await asUser(P);
  await db.exec(`insert into public.privacy_requests (user_id, kind) values ('${P}', 'copia')`);
  await db.exec(`insert into public.privacy_requests (user_id, kind) values ('${P}', 'exclusao')`);
  await expectError(`insert into public.privacy_requests (user_id, kind) values ('${P}', 'copia')`, /duplicate|unique/);
  await expectError(`insert into public.privacy_requests (user_id, kind) values ('${D}', 'copia')`, /row-level security/);
  await expectError(`insert into public.privacy_requests (user_id, kind, status) values ('${P}', 'copia', 'concluido')`, /permission denied/);
  const meus = await rows(`select kind from public.privacy_requests`);
  if (meus.length !== 2) throw new Error(`viu ${meus.length} pedidos`);
  // O próprio titular não muda a situação.
  await db.exec(`update public.privacy_requests set status = 'concluido', resolved_at = now()`);
  await asAdmin();
  const [{ n }] = await rows(`select count(*)::int n from public.privacy_requests where status = 'aberto'`);
  if (n !== 2) throw new Error('titular conseguiu mudar a situação');
  // Outro usuário não vê os pedidos.
  await asUser(D);
  const deOutro = await rows(`select * from public.privacy_requests`);
  if (deOutro.length) throw new Error('outro usuário viu pedidos');
  // O encarregado resolve, e fica auditado.
  await asUser(X);
  await db.exec(`update public.privacy_requests set status = 'concluido', resolved_at = now(), resolved_by = '${X}' where kind = 'copia'`);
  await asAdmin();
  const [{ a }] = await rows(`select count(*)::int a from audit.log where table_name = 'privacy_requests' and operation = 'UPDATE'`);
  if (a !== 1) throw new Error(`auditoria registrou ${a} mudanças`);
  await asUser(null, 'anon');
  await expectError(`select * from public.privacy_requests`, /permission denied/);
});

await test('cadastro do passageiro: data de nascimento e cidade; parceiro não troca a cidade', async () => {
  await seed();
  await asUser(P);
  await db.exec(`update public.profiles set full_name = 'Maria Souza', phone = '+5512991234567' where id = '${P}'`);
  await expectError(pedido(), /data de nascimento/);
  await expectError(`update public.profiles set birth_date = current_date + 1 where id = '${P}'`, /check/);
  await db.exec(`update public.profiles set birth_date = '1990-05-20', city_id = 5 where id = '${P}'`);
  await rows(pedido());
  await asUser(D);
  await expectError(`update public.profiles set city_id = 5 where id = '${D}'`, /análise do cadastro/);
  await asAdmin();
  const [l] = await rows(`select new_data ->> 'birth_date' d from audit.log
    where table_name = 'profiles' and operation = 'UPDATE' and record_id = $1 order by id desc limit 1`, [P]);
  if (l.d !== '[dado pessoal]') throw new Error(`data de nascimento vazou no log: ${l.d}`);
});

// ---------------------------------------------------------------------------
// Corrida do lado do motorista (23/11/2026)
// ---------------------------------------------------------------------------

await test('motorista: fica online, vê a corrida da cidade e leva até o fim', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido());

  await asUser(D);
  const [{ antes }] = await rows(`select public.corridas_disponiveis() as antes`);
  if (antes.length !== 0) throw new Error('mostrou corrida com o motorista offline');

  await db.exec(`select public.ficar_online()`);
  const [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 1 || lista[0].id !== id || lista[0].passageiro !== 'Maria') throw new Error(JSON.stringify(lista));
  if (lista[0].parte_cents !== parteDoMotorista(lista[0].preco_cents)) throw new Error('parte do motorista errada');
  // Mapa na lista (03/12/2026): coordenadas [lng, lat] de embarque e destino antes do aceite.
  if (lista[0].origem_coord?.[1] !== ORIGEM[0] || lista[0].origem_coord?.[0] !== ORIGEM[1]) throw new Error(`embarque no mapa: ${JSON.stringify(lista[0].origem_coord)}`);
  if (lista[0].destino_coord?.[1] !== DESTINO[0] || lista[0].destino_coord?.[0] !== DESTINO[1]) throw new Error(`destino no mapa: ${JSON.stringify(lista[0].destino_coord)}`);
  if (JSON.stringify(lista).includes('Souza') || JSON.stringify(lista).includes('+55')) throw new Error('expôs dado do passageiro');

  await db.exec(`select public.aceitar_corrida('${id}')`);
  await asAdmin();
  const [{ s1 }] = await rows(`select private.status_do_parceiro('${D}') as s1`);
  await asUser(D);
  if (s1 !== 'on_ride') throw new Error(`status depois do aceite: ${s1}`);
  await expectError(`select public.ficar_offline()`, /termine a corrida/);
  const [{ atual }] = await rows(`select public.minha_corrida_motorista() as atual`);
  if (atual.status !== 'accepted' || atual.passageiro !== 'Maria') throw new Error(JSON.stringify(atual));

  await expectError(`select public.concluir_corrida('${id}')`, /não está em andamento/);
  await db.exec(`select public.iniciar_corrida('${id}')`);
  await db.exec(`select public.concluir_corrida('${id}')`);
  await asAdmin();
  const [{ s2 }] = await rows(`select private.status_do_parceiro('${D}') as s2`);
  await asUser(D);
  if (s2 !== 'online') throw new Error(`status depois de concluir: ${s2}`);
  const [{ nada }] = await rows(`select public.minha_corrida_motorista() as nada`);
  if (nada !== null) throw new Error('corrida concluída continuou ativa');

  await asUser(P);
  const [{ c }] = await rows(`select public.minha_corrida($1) as c`, [id]);
  if (c.status !== 'completed') throw new Error(`passageiro viu ${c.status}`);
});

await test('motorista: corrida de outra cidade e bloqueio ficam de fora; o primeiro aceite leva', async () => {
  await seed();
  await cadastrarPassageiro();
  // Segundo motorista, na mesma cidade.
  await db.exec(`update public.profiles set kind = 'driver', city_id = 4, status = 'active' where id = '${X}'`);
  await asUser(P);
  const [{ id }] = await rows(pedido());

  await asUser(D);
  await db.exec(`select public.ficar_online()`);
  await asUser(X);
  await db.exec(`select public.ficar_online()`);
  await db.exec(`select public.aceitar_corrida('${id}')`);
  await asUser(D);
  await expectError(`select public.aceitar_corrida('${id}')`, /já foi aceita/);

  // Bloqueio: o passageiro bloqueou D; a próxima corrida não aparece para D.
  await asAdmin();
  await db.exec(`update public.rides set status = 'cancelled', cancel_reason = 'teste' where id = '${id}'`);
  await db.exec(`insert into public.shift_events (partner_id, status) values ('${X}', 'online')`);
  await db.exec(`insert into public.user_blocks (blocker_id, blocked_id) values ('${P}', '${D}')`);
  await asUser(P);
  const [{ id: outra }] = await rows(pedido());
  await asUser(D);
  const [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 0) throw new Error('motorista bloqueado viu a corrida');
  await expectError(`select public.aceitar_corrida('${outra}')`, /não está disponível/);

  // Outra cidade: motorista de Pindamonhangaba não vê corrida de Taubaté.
  await asAdmin();
  await db.exec(`update public.cities set active = true where id = 5`);
  await db.exec(`update public.profiles set city_id = 5 where id = '${X}'`);
  await asUser(X);
  const [{ deoutra }] = await rows(`select public.corridas_disponiveis() as deoutra`);
  if (deoutra.length !== 0) throw new Error('viu corrida de outra cidade');
});

await test('motorista: cancela antes do embarque com motivo; passageiro e visitante não usam as funções', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido());
  await expectError(`select public.ficar_online()`, /motorista aprovado/);
  await expectError(`select public.aceitar_corrida('${id}')`, /motorista aprovado/);
  await asUser(D);
  await db.exec(`select public.ficar_online()`);
  await db.exec(`select public.aceitar_corrida('${id}')`);
  await expectError(`select public.cancelar_corrida_motorista('${id}', ' ')`, /motivo/);
  await db.exec(`select public.cancelar_corrida_motorista('${id}', 'Pneu furado')`);
  const [r] = await rows(`select status, cancel_reason from public.rides where id = $1`, [id]);
  if (r.status !== 'cancelled' || !r.cancel_reason.startsWith('motorista:')) throw new Error(JSON.stringify(r));
  await asUser(null, 'anon');
  await expectError(`select public.corridas_disponiveis()`, /permission denied/);
});

await test('motorista: vê corridas perto de onde está, em qualquer cidade liberada', async () => {
  await seed();
  await cadastrarPassageiro();
  // Motorista cadastrado em Pindamonhangaba; a corrida é em Taubaté.
  await db.exec(`update public.cities set active = true where id = 5`);
  await db.exec(`update public.profiles set city_id = 5 where id = '${D}'`);
  await asUser(P);
  const [{ id }] = await rows(pedido());

  await asUser(D);
  await db.exec(`select public.ficar_online()`);
  let [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 0) throw new Error('sem localização, viu corrida fora da cidade de cadastro');

  // Em Taubaté, a 1 km do embarque: vê e aceita.
  await db.exec(`select public.informar_localizacao(-23.0300, -45.5600)`);
  [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 1 || lista[0].id !== id) throw new Error(JSON.stringify(lista));

  // Em Pindamonhangaba, longe do embarque: não vê nem aceita.
  await db.exec(`select public.informar_localizacao(-22.9246, -45.4613)`);
  [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 0) throw new Error('viu corrida a mais de 10 km');
  await expectError(`select public.aceitar_corrida('${id}')`, /longe de você/);

  // Localização vencida volta para a cidade de cadastro.
  await db.exec(`select public.informar_localizacao(-23.0300, -45.5600)`);
  await asAdmin();
  await db.exec(`update public.partner_locations set updated_at = now() - interval '5 minutes' where partner_id = '${D}'`);
  await asUser(D);
  [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 0) throw new Error('localização vencida ainda valeu');

  // A posição é auditada com as coordenadas escondidas, e outro usuário não a vê.
  await asAdmin();
  const [l] = await rows(`select new_data::text t from audit.log where table_name = 'partner_locations' order by id desc limit 1`);
  if (!l || l.t.includes('-23.03')) throw new Error(`log expôs a localização: ${l && l.t}`);
  await asUser(P);
  const deOutro = await rows(`select * from public.partner_locations`);
  if (deOutro.length) throw new Error('passageiro viu a localização do motorista');
  await expectError(`select public.informar_localizacao(-23, -45)`, /motorista aprovado/);
});

await test('preço: corrida de até 3 km sai a R$ 2,00 por km em qualquer horário', async () => {
  await seed();
  const casos = [
    // [quando, km, min, faixa, preço]
    ['2026-11-23 10:00-03', 2.5, 6, 'curta', 2.5 * 200 + 6 * 35],
    ['2026-11-23 02:00-03', 2.5, 6, 'curta', 2.5 * 200 + 6 * 35],
    ['2026-11-23 10:00-03', 3, 7, 'curta', 3 * 200 + 7 * 35],
    ['2026-11-23 10:00-03', 3.1, 7, 'padrao', Math.round(3.1 * 170 + 7 * 35)],
    ['2026-11-23 02:00-03', 3.1, 7, 'madrugada', Math.round(3.1 * 190 + 7 * 35)],
  ];
  for (const [quando, km, min, faixa, preco] of casos) {
    // Centro de Taubaté até uns 2 km em linha reta.
    const [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -23.0100, -45.5500, $1, $2, $3::timestamptz)`, [km, min, quando]);
    if (c.faixa !== faixa || c.preco_cents !== preco) throw new Error(`${quando} ${km} km: ${JSON.stringify(c)}`);
  }
});

await test('chuva: R$ 2,00 por km e R$ 0,70 por minuto com chance de 75% e 0,5 mm', async () => {
  await seed();
  // Leitura do Open-Meteo: código 61 (chuva fraca) em Taubaté.
  await db.exec(`select private.gravar_clima(4::smallint, '{"current": {"precipitation": 0.6, "precipitation_probability": 80, "weather_code": 61}}'::jsonb)`);
  const [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 10:00-03')`);
  if (c.faixa !== 'chuva' || !c.chuva || c.preco_cents !== 6 * 200 + 12 * 70) throw new Error(JSON.stringify(c));
  // De madrugada também.
  const [m] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 02:00-03')`);
  if (m.faixa !== 'chuva') throw new Error(JSON.stringify(m));
  // Caso do fundador (24/11/2026): 18,3 km e 33 min com chuva = R$ 59,70.
  const [f] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.90, -45.46, 18.3, 33, '2026-11-24 18:00-03')`);
  if (f.faixa !== 'chuva' || f.preco_cents !== 5970) throw new Error(JSON.stringify(f));

  // Pedido grava a chuva e a fonte.
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido());
  await asAdmin();
  const [r] = await rows(`select rain, rain_source, pricing_band from public.rides where id = $1`, [id]);
  if (!r.rain || !r.rain_source.startsWith('open-meteo') || r.pricing_band !== 'chuva') throw new Error(JSON.stringify(r));
});

await test('chuva: céu nublado, garoa fraca, chance abaixo de 75%, leitura velha ou cidade longe não cobram chuva', async () => {
  await seed();
  // Nublado (código 3), sem precipitação.
  await db.exec(`select private.gravar_clima(4::smallint, '{"current": {"precipitation": 0, "weather_code": 3}}'::jsonb)`);
  let [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 10:00-03')`);
  if (c.chuva || c.faixa !== 'padrao') throw new Error(JSON.stringify(c));
  // Garoa estimada pelo modelo, ou chance abaixo de 75% ou sem chance, não é chuva (24/11/2026).
  for (const [mm, cod, pct] of [[0.1, 51, 90], [0.2, 95, 80], [0.4, 61, 100], [0.6, 61, 74], [2, 63, null]]) {
    const chance = pct === null ? '' : `"precipitation_probability": ${pct}, `;
    await db.exec(`select private.gravar_clima(4::smallint, '{"current": {"precipitation": ${mm}, ${chance}"weather_code": ${cod}}}'::jsonb)`);
    [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 10:00-03')`);
    if (c.chuva) throw new Error(`${mm} mm e ${pct}% cobrou chuva`);
  }
  // Chuva, mas leitura de 40 minutos atrás.
  await db.exec(`select private.gravar_clima(4::smallint, '{"current": {"precipitation": 2, "precipitation_probability": 90, "weather_code": 63}}'::jsonb)`);
  await db.exec(`update public.city_weather set lido_em = now() - interval '40 minutes' where city_id = 4`);
  [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 10:00-03')`);
  if (c.chuva) throw new Error('leitura velha cobrou chuva');
  // Chovendo só em Guaratinguetá: embarque em Taubaté não paga chuva.
  await db.exec(`select private.gravar_clima(7::smallint, '{"current": {"precipitation": 3, "precipitation_probability": 90, "weather_code": 65}}'::jsonb)`);
  [c] = await rows(`select * from private.cotacao(-23.0262, -45.5557, -22.98, -45.54, 6, 12, '2026-11-23 10:00-03')`);
  if (c.chuva) throw new Error('cobrou chuva de outra cidade');
  // Qualquer pessoa pode ver o clima, mas não alterar.
  await asUser(null, 'anon');
  const lidos = await rows(`select chovendo from public.city_weather`);
  if (!lidos.length) throw new Error('visitante não leu o clima');
  await expectError(`update public.city_weather set chovendo = true`, /permission denied/);
});

// ---------------------------------------------------------------------------
// Chat da corrida (24/11/2026)
async function ouvirCanal(uid, rideId) {
  await asUser(uid);
  await db.query(`select set_config('realtime.topic', $1, true)`, [`ride:${rideId}`]);
  const r = await rows(`select payload from realtime.messages where topic = $1`, [`ride:${rideId}`]);
  await asAdmin();
  return r;
}

await test('chat: passageiro e motorista conversam na corrida ativa, pelo canal privado', async () => {
  await seed();
  const id = await newRide('accepted');
  await asUser(P);
  await db.query(`insert into public.ride_messages (ride_id, body) values ($1, '  Estou de camisa azul  ')`, [id]);
  await asUser(D);
  await db.query(`insert into public.ride_messages (ride_id, body, quick_reply) values ($1, 'qualquer coisa', 'na_porta')`, [id]);
  const lidas = await rows(`select sender_id, body, quick_reply from public.ride_messages where ride_id = $1`, [id]);
  if (lidas.length !== 2) throw new Error(`motorista leu ${lidas.length}`);
  const rapida = lidas.find(m => m.quick_reply);
  if (rapida.body !== 'Estou na porta' || rapida.sender_id !== D) throw new Error(JSON.stringify(rapida));
  if (!lidas.some(m => m.body === 'Estou de camisa azul')) throw new Error('texto não foi aparado');
  await asAdmin();
  // O banco espalhou as duas no canal; o passageiro ouve, outro usuário não.
  const doPassageiro = await ouvirCanal(P, id);
  if (doPassageiro.length !== 2) throw new Error(`passageiro ouviu ${doPassageiro.length}`);
  if ((await ouvirCanal(X, id)).length) throw new Error('outro usuário ouviu o canal');
});

await test('chat: quem não é da corrida não lê nem escreve, e ninguém escreve em nome de outro', async () => {
  await seed();
  const id = await newRide('in_progress');
  await asUser(P);
  await db.query(`insert into public.ride_messages (ride_id, body) values ($1, 'oi')`, [id]);
  await expectError(`insert into public.ride_messages (ride_id, sender_id, body) values ('${id}', '${D}', 'falso')`, /permission denied/);
  await expectError(`insert into public.ride_messages (ride_id, body, quick_reply) values ('${id}', 'x', 'inventado')`, /desconhecida/);
  await expectError(`insert into public.ride_messages (ride_id, body) values ('${id}', '${'a'.repeat(501)}')`, /check/);
  await expectError(`update public.ride_messages set body = 'editado'`, /permission denied/);
  await expectError(`delete from public.ride_messages`, /permission denied/);
  await asUser(X);
  if ((await rows(`select 1 from public.ride_messages where ride_id = $1`, [id])).length) throw new Error('outro usuário leu o chat');
  await expectError(`insert into public.ride_messages (ride_id, body) values ('${id}', 'intruso')`, /row-level security/);
  // A equipe de suporte lê para disputas.
  await asUser(S);
  const [{ n }] = await rows(`select count(*)::int n from public.ride_messages where ride_id = $1`, [id]);
  if (n !== 1) throw new Error(`suporte leu ${n}`);
});

await test('chat: fecha com a corrida concluída, e o histórico continua para os dois', async () => {
  await seed();
  const id = await newRide('in_progress');
  await asUser(D);
  await db.query(`insert into public.ride_messages (ride_id, body, quick_reply) values ($1, '', 'a_caminho_destino')`, [id]);
  await asAdmin();
  await db.query(`update public.rides set status = 'completed' where id = $1`, [id]);
  await asUser(P);
  await expectError(`insert into public.ride_messages (ride_id, body) values ('${id}', 'depois')`, /row-level security/);
  const [{ n }] = await rows(`select count(*)::int n from public.ride_messages where ride_id = $1`, [id]);
  if (n !== 1) throw new Error(`histórico com ${n}`);
  await asAdmin();
  if ((await ouvirCanal(P, id)).length) throw new Error('canal aberto depois da corrida');
  // Corrida ainda sem motorista também não tem chat.
  const pedida = await newRide('requested');
  await asUser(P);
  await expectError(`insert into public.ride_messages (ride_id, body) values ('${pedida}', 'cadê?')`, /row-level security/);
});

await test('chat: texto da mensagem é mascarado no log de auditoria', async () => {
  await seed();
  const id = await newRide('accepted');
  await asUser(P);
  await db.query(`insert into public.ride_messages (ride_id, body) values ($1, 'meu apto é o 42')`, [id]);
  await asAdmin();
  const [r] = await rows(`select new_data ->> 'body' body from audit.log where table_name = 'ride_messages'`);
  if (r.body !== '[dado pessoal]') throw new Error(`texto vazou: ${r.body}`);
});

await test('celular do motorista: só para o passageiro e só com a corrida ativa', async () => {
  await seed();
  await db.exec(`update public.profiles set phone = '+5512991234567' where id = '${D}'`);
  const id = await newRide('accepted');
  await asUser(P);
  let [{ tel }] = await rows(`select public.contato_do_motorista($1) tel`, [id]);
  if (tel !== '+5512991234567') throw new Error(`veio ${tel}`);
  await asUser(X);
  await expectError(`select public.contato_do_motorista('${id}')`, /não encontrada/);
  await asAdmin();
  await db.query(`update public.rides set status = 'in_progress' where id = $1`, [id]);
  await db.query(`update public.rides set status = 'completed' where id = $1`, [id]);
  await asUser(P);
  [{ tel }] = await rows(`select public.contato_do_motorista($1) tel`, [id]);
  if (tel !== null) throw new Error('celular apareceu depois da corrida');
});

// ---------------------------------------------------------------------------
// Folga escolhida e painel de motoristas (25/11/2026)
// ---------------------------------------------------------------------------

// Mais motoristas aprovados em Taubaté (cidade 4), além de D.
async function maisMotoristas(n) {
  const ids = [];
  for (let i = 0; i < n; i++) {
    const id = `00000000-0000-0000-0000-0000000001${String(i).padStart(2, '0')}`;
    await db.query(`insert into auth.users (id) values ($1)`, [id]);
    await db.query(`update public.profiles set kind = 'driver', city_id = 4, status = 'active' where id = $1`, [id]);
    ids.push(id);
  }
  return ids;
}

await test('folga: motorista escolhe um dia da semana aberta e pode trocar', async () => {
  await seed();
  await asUser(D);
  const [{ s }] = await rows(`select public.minha_semana() s`);
  const livres = s.escolha.opcoes.filter((o) => o.livre).map((o) => o.dia);
  if (!livres.length) throw new Error(`sem opção: ${JSON.stringify(s.escolha)}`);
  const [{ s: depois }] = await rows(`select public.escolher_folga($1) s`, [livres[0]]);
  if (depois.escolha.escolhido !== livres[0] || depois.escolha.escolhida_por !== 'driver') {
    throw new Error(JSON.stringify(depois.escolha));
  }
  if (livres.length > 1) {
    const [{ s: troca }] = await rows(`select public.escolher_folga($1) s`, [livres.at(-1)]);
    if (troca.escolha.escolhido !== livres.at(-1)) throw new Error('não trocou');
  }
  // Hoje já chegou; dia fora da semana aberta também não vale.
  await expectError(`select public.escolher_folga((now() at time zone 'America/Sao_Paulo')::date)`, /folga/);
  await expectError(`select public.escolher_folga('${s.escolha.semana}'::date + 7)`, /folga/);
});

await test('folga: com 30% mínimo trabalhando, o dia lota e some das opções', async () => {
  await seed();
  const outros = await maisMotoristas(3); // 4 aprovados: 2 trabalham (30% para cima), 2 podem folgar
  const [{ semana }] = await rows(`select private.semana_da_escolha(clock_timestamp()) semana`);
  const [{ dia }] = await rows(`select max($1::date + i)::text dia from generate_series(0, 6) i`, [semana]); // domingo
  for (const id of outros.slice(0, 2)) {
    await db.query(`insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
      values ($1, $2, $3, 4, 'driver')`, [id, semana, dia]);
  }
  await asUser(D);
  const [{ s }] = await rows(`select public.minha_semana() s`);
  const domingo = s.escolha.opcoes.find((o) => o.dia === dia);
  if (!domingo || domingo.livre) throw new Error(`domingo devia estar cheio: ${JSON.stringify(s.escolha.opcoes)}`);
  await expectError(`select public.escolher_folga('${dia}')`, /cheio/);
});

await test('folga: numa cidade com 1 motorista, ele sempre pode folgar', async () => {
  await seed();
  const [{ v }] = await rows(`select private.vagas_de_folga(4::smallint, '2026-12-06') v`);
  if (v !== 1) throw new Error(`vagas ${v}`);
});

await test('folga: quem não escolheu fica com terça ou quarta, a que tiver vaga', async () => {
  await seed();
  const [outro] = await maisMotoristas(1); // 2 aprovados: 1 folga por dia
  const [{ n }] = await rows(`select private.distribuir_folgas('2026-11-30') n`);
  if (n !== 2) throw new Error(`distribuiu ${n}`);
  const dias = (await rows(`select day_off::text d, chosen_by from public.driver_days_off
    where week_start = '2026-11-30' order by day_off`)).map((r) => `${r.d}/${r.chosen_by}`);
  if (dias.join() !== '2026-12-01/system,2026-12-02/system') throw new Error(dias.join());
  const [{ n: de_novo }] = await rows(`select private.distribuir_folgas('2026-11-30') n`);
  if (de_novo !== 0) throw new Error('distribuiu duas vezes');
  void outro;
});

await test('folga: no dia escolhido o Ficar online trava e a tarefa tira do ar', async () => {
  await seed();
  await jornada([['online', "now() - interval '1 hour'"]]); // estava online antes de virar o dia
  await db.exec(`insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
    select '${D}', private.inicio_da_semana(h), h, 4, 'driver'
      from (select (now() at time zone 'America/Sao_Paulo')::date h) x`);
  const j = await situacao();
  if (j.bloqueio !== 'folga_escolhida') throw new Error(JSON.stringify(j));
  await expectError(`insert into public.shift_events (partner_id, status) values ('${D}', 'online')`, /folga/);

  const [{ n }] = await rows(`select private.encerrar_jornadas_excedidas() n`);
  if (n !== 1) throw new Error(`tirou ${n}`);
});

await test('folga: motorista vê só a dele e não grava direto na tabela', async () => {
  await seed();
  await db.exec(`insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
    values ('${D}', '2026-11-30', '2026-12-01', 4, 'system')`);
  await asUser(D);
  const [{ n }] = await rows(`select count(*)::int n from public.driver_days_off`);
  if (n !== 1) throw new Error(`viu ${n}`);
  await expectError(`insert into public.driver_days_off (partner_id, week_start, day_off, city_id, chosen_by)
    values ('${D}', '2026-12-07', '2026-12-08', 4, 'driver')`, /permission denied/);
  await asUser(X);
  const [{ n: outro }] = await rows(`select count(*)::int n from public.driver_days_off`);
  if (outro !== 0) throw new Error('viu folga de outro');
  await expectError(`select public.escolher_folga('2026-12-08')`, /motorista aprovado/);
});

await test('painel: fictício (@vmob.invalid) aparece online e marcado como teste; o real segue sem sinal', async () => {
  await seed();
  await jornada([['online', "now() - interval '2 hours'"]]); // D real, online sem posição
  await db.query(`update auth.users set email = 'motorista.teste9@vmob.invalid' where id = $1`, [X]);
  await db.query(`update public.profiles set kind = 'driver', city_id = 4, status = 'active' where id = $1`, [X]);
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [X]);
  await db.exec('alter table public.partner_locations disable trigger user');
  await db.query(`insert into public.partner_locations (partner_id, lat, lng, updated_at) values ($1, -23.02, -45.55, now() - interval '1 hour')`, [X]);
  await db.exec('alter table public.partner_locations enable trigger user');

  await asUser(S);
  const [{ f }] = await rows(`select public.painel_frota(4::smallint) f`);
  const ficticio = f.motoristas.find((m) => m.id === X);
  const real = f.motoristas.find((m) => m.id === D);
  if (ficticio?.situacao !== 'online' || ficticio.teste !== true) throw new Error(`fictício: ${JSON.stringify(ficticio)}`);
  if (real?.situacao !== 'sem_sinal' || real.teste !== false) throw new Error(`real: ${JSON.stringify(real)}`);
  const [{ m }] = await rows(`select public.painel_mapa(4::smallint) m`);
  if (!m.motoristas.some((x) => x.id === X && x.teste === true && x.situacao === 'online')) throw new Error(JSON.stringify(m.motoristas));
});

await test('painel: equipe vê motoristas online, em corrida e sem sinal; motorista não vê', async () => {
  await seed();
  const [outro] = await maisMotoristas(1);
  await jornada([['online', "now() - interval '2 hours'"]]); // D online sem posição: sem sinal
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [outro]);
  await db.query(`insert into public.partner_locations (partner_id, lat, lng) values ($1, -23.02, -45.55)`, [outro]);

  await asUser(S);
  const [{ p }] = await rows(`select public.painel_motoristas() p`);
  const taubate = p.por_cidade.find((c) => c.cidade === 'Taubaté');
  if (!taubate || taubate.aprovados !== 2 || taubate.online !== 1 || taubate.sem_sinal !== 1) {
    throw new Error(JSON.stringify(p.por_cidade));
  }
  const ficha = p.motoristas.find((m) => m.id === D);
  if (ficha.situacao !== 'sem_sinal' || !(ficha.horas_hoje >= 0)) throw new Error(JSON.stringify(ficha));
  if (JSON.stringify(p).includes('-23.02') || 'cpf' in ficha || 'telefone' in ficha) throw new Error('dado demais no painel');
  if (!p.online_por_hora.length) throw new Error('sem série por hora');

  await asUser(D);
  await expectError(`select public.painel_motoristas()`, /equipe/);
  await asUser(null, 'anon');
  await expectError(`select public.painel_motoristas()`, /permission denied/);
});

// ---------------------------------------------------------------------------
// Painel operacional interno (29/11/2026)
// ---------------------------------------------------------------------------
await test('painel operacional: só a equipe lê e grava ocorrências e chamados', async () => {
  await seed();
  const corrida = await newRide('completed');

  await asUser(P);
  await expectError(`insert into public.support_tickets (ride_id, kind, description) values ('${corrida}', 'reclamacao', 'teste')`,
    /row-level security|permission denied/);
  await expectError(`insert into public.ops_incidents (city_id, category, description) values (4, 'bloqueio_via', 'rua fechada')`,
    /row-level security|permission denied/);
  await expectError(`select public.painel_pulso()`, /equipe/);
  await expectError(`select public.painel_frota()`, /equipe/);
  await expectError(`select public.painel_atendimento()`, /equipe/);
  const [{ eu }] = await rows(`select public.sou_da_equipe() eu`);
  if (eu) throw new Error('passageiro passou por equipe');

  await asUser(S);
  const [{ sou }] = await rows(`select public.sou_da_equipe() sou`);
  if (!sou) throw new Error('equipe não reconhecida');
  const [t] = await rows(`insert into public.support_tickets (ride_id, kind, urgency, description, passenger_id)
    values ($1, 'reclamacao', 'alta', 'motorista grosseiro', $2) returning *`, [corrida, X]);
  if (t.passenger_id !== P || t.driver_id !== D || t.city_id !== 4 || t.created_by !== S) {
    throw new Error(`chamado não herdou a corrida: ${JSON.stringify(t)}`);
  }
  await db.query(`insert into public.support_ticket_notes (ticket_id, note) values ($1, 'liguei para o passageiro')`, [t.id]);
  await expectError(`update public.support_ticket_notes set note = 'outra'`, /permission denied|somente inclusão/);
  await expectError(`delete from public.support_tickets`, /permission denied/);
  const [r] = await rows(`update public.support_tickets set status = 'resolvido' where id = $1 returning resolved_at`, [t.id]);
  if (!r.resolved_at) throw new Error('resolvido sem data');

  const [o] = await rows(`insert into public.ops_incidents (city_id, category, description, place)
    values (4, 'bloqueio_via', 'obra na avenida', 'Av. Independência') returning created_by, status`);
  if (o.created_by !== S || o.status !== 'ativo') throw new Error(JSON.stringify(o));

  await asUser(null, 'anon');
  await expectError(`select * from public.support_tickets`, /permission denied/);
  await expectError(`select public.painel_pulso()`, /permission denied/);

  await asAdmin();
  const [{ n }] = await rows(`select count(*)::int n from audit.log
    where table_name in ('support_tickets', 'support_ticket_notes', 'ops_incidents')`);
  if (n < 4) throw new Error(`auditoria registrou ${n}`);
});

await test('painel operacional: pulso conta frota, fila excedida, surto e cancelamentos', async () => {
  await seed();
  await maisMotoristas(1);
  await newRide('completed');                 // D aceitou e concluiu
  const cancelada = await newRide('accepted');
  await db.query(`update public.rides set status = 'cancelled', cancel_reason = 'motorista: pneu furado' where id = $1`, [cancelada]);
  for (const minutos of [12, 1]) {             // dois pedidos esperando, um passou do limite
    await db.query(`insert into public.rides (passenger_id, city_id, modal, quoted_price_cents, pricing_band,
      pricing_reason, quoted_at, requested_at, origin_label)
      values ($1, 4, 'car', 1500, 'diurna', 'clock', now(), now() - make_interval(mins => $2), 'Rua A, 10')`, [P, minutos]);
  }

  await asUser(S);
  const [{ p }] = await rows(`select public.painel_pulso(null, 5) p`);
  if (p.frota.aprovados !== 2) throw new Error(JSON.stringify(p.frota));
  if (p.hoje.concluidas !== 1 || p.hoje.canceladas_motorista !== 1 || p.hoje.aguardando !== 2) {
    throw new Error(JSON.stringify(p.hoje));
  }
  if (p.fila_excedida.length !== 1 || p.fila_excedida[0].espera_min < 12) throw new Error(JSON.stringify(p.fila_excedida));
  if (!p.surtos.find((s) => s.cidade === 'Taubaté' && s.aguardando === 2)) throw new Error(JSON.stringify(p.surtos));
  const [{ q }] = await rows(`select public.painel_pulso(5::smallint, 5) q`); // Pinda: nada
  if (q.hoje.pedidas !== 0 || q.frota.aprovados !== 0) throw new Error(JSON.stringify(q));
});

await test('painel operacional: frota mostra CNH vencendo e atendimento sinaliza reincidência', async () => {
  await seed();
  await db.exec(`insert into public.driver_applications (partner_id, status, cnh_expires_on)
    values ('${D}', 'approved', (now() at time zone 'America/Sao_Paulo')::date + 10)`);
  const corrida = await newRide('completed');

  await asUser(S);
  for (let i = 0; i < 3; i++) {
    await db.query(`insert into public.support_tickets (ride_id, kind, description) values ($1, 'reclamacao', 'atrasou')`, [corrida]);
  }
  const [{ f }] = await rows(`select public.painel_frota() f`);
  const ficha = f.motoristas.find((m) => m.id === D);
  if (ficha.cnh_alerta !== 'vence_logo' || ficha.reclamacoes_30d !== 3 || ficha.concluidas_30d !== 1) {
    throw new Error(JSON.stringify(ficha));
  }
  if (!f.cotas.find((c) => c.cidade === 'Taubaté' && c.ativos === 1)) throw new Error(JSON.stringify(f.cotas));

  const [{ a }] = await rows(`select public.painel_atendimento() a`);
  if (a.chamados.length !== 3 || a.reincidentes[0]?.motorista_id !== D) throw new Error(JSON.stringify(a.reincidentes));

  const [{ c }] = await rows(`select public.painel_contexto_da_corrida($1) c`, [corrida]);
  if (c.motorista.id !== D || c.passageiro.id !== P || c.passageiro.chamados !== 3) throw new Error(JSON.stringify(c));
});

await test('painel operacional: aba Seguro conta corridas e km, e lista acidentes', async () => {
  await seed();
  await newRide('completed');
  await db.exec(`update public.rides set distance_km = 6.5 where status = 'completed'`);
  await newRide('in_progress');

  await asUser(S);
  await db.query(`insert into public.ops_incidents (city_id, category, description) values (4, 'acidente', 'batida leve no cruzamento')`);
  const [{ s }] = await rows(`select public.painel_seguro() s`);
  if (s.em_curso.com_passageiro !== 1) throw new Error(JSON.stringify(s.em_curso));
  const hoje = s.periodos.find((p) => p.periodo === 'hoje');
  if (hoje.iniciadas !== 2 || hoje.concluidas !== 1 || Number(hoje.km) !== 6.5) throw new Error(JSON.stringify(s.periodos));
  if (s.por_dia.length !== 30 || s.sinistros.length !== 1) throw new Error(`${s.por_dia.length} dias, ${s.sinistros.length} sinistros`);
  if (JSON.stringify(s).match(/cents|reais|valor/)) throw new Error('a aba de seguro não mostra dinheiro');
  const [{ q }] = await rows(`select public.painel_seguro(5::smallint) q`);
  if (q.periodos[0].iniciadas !== 0) throw new Error('filtro de cidade');

  await asUser(P);
  await expectError(`select public.painel_seguro()`, /equipe/);
});

await test('painel operacional: pulso mostra chuva, pedidos por hora e jornada perto do limite', async () => {
  await seed();
  await jornada([['online', "now() - interval '10 hours 30 minutes'"]]);
  await db.exec(`insert into public.city_weather (city_id, chovendo, precipitacao_mm, chance_chuva_pct, fonte, lido_em)
    values (4, true, 1.2, 90, 'open-meteo', now() - interval '1 hour')`);
  await newRide('requested');

  await asUser(S);
  const [{ p }] = await rows(`select public.painel_pulso() p`);
  const taubate = p.clima.find((c) => c.cidade === 'Taubaté');
  if (!taubate?.chovendo || !taubate.desatualizado) throw new Error(JSON.stringify(p.clima));
  if (p.pedidos_por_hora.reduce((s, h) => s + h.pedidos, 0) !== 1) throw new Error(JSON.stringify(p.pedidos_por_hora));
  const d = p.jornada_no_limite.find((m) => m.id === D);
  if (!d || d.nivel !== 'dez_horas' || !(d.horas_24h >= 10)) throw new Error(JSON.stringify(p.jornada_no_limite));
});

await test('painel operacional: frota traz a fila de cadastros em análise', async () => {
  await seed();
  await db.exec(`insert into public.driver_applications (partner_id, status, full_name, city_id, submitted_at)
    values ('${X}', 'submitted', 'Fulano de Tal', 4, now() - interval '3 days')`);
  await asUser(S);
  const [{ f }] = await rows(`select public.painel_frota() f`);
  if (f.cadastros.length !== 1 || f.cadastros[0].dias !== 3) throw new Error(JSON.stringify(f.cadastros));
});

await test('painel operacional: mapa, qualidade e saúde do sistema só para a equipe', async () => {
  await seed();
  const corrida = await newRide('completed');
  await db.query(`insert into public.ratings (ride_id, author_id, target_id, stars, tags)
    values ($1, $2, $3, 3, array['Motorista grosseiro ou inadequado'])`, [corrida, P, D]);
  await db.query(`insert into public.ratings (ride_id, author_id, target_id, stars) values ($1, $2, $3, 5)`, [corrida, D, P]);
  await db.query(`insert into public.partner_locations (partner_id, lat, lng) values ($1, -23.02, -45.55)`, [D]);
  await jornada([['online', "now() - interval '1 hour'"]]);
  await db.exec(`insert into public.rides (passenger_id, city_id, modal, quoted_price_cents, pricing_band, pricing_reason,
    quoted_at, origin_lat, origin_lng) values ('${X}', 4, 'car', 1500, 'diurna', 'clock', now(), -23.03, -45.56)`);

  await asUser(S);
  const [{ m }] = await rows(`select public.painel_mapa() m`);
  if (m.motoristas.length !== 1 || m.motoristas[0].situacao !== 'online' || m.pedidos.length !== 1) {
    throw new Error(JSON.stringify(m));
  }
  const [{ q }] = await rows(`select public.painel_qualidade() q`);
  if (Number(q.resumo.media_motoristas_30d) !== 3 || Number(q.resumo.media_passageiros_30d) !== 5) throw new Error(JSON.stringify(q.resumo));
  if (q.abaixo_de_4_6[0]?.id !== D || q.motivos[0]?.motivo !== 'Motorista grosseiro ou inadequado') throw new Error(JSON.stringify(q));
  if (q.estrelas.find((e) => e.estrelas === 3).total !== 1) throw new Error(JSON.stringify(q.estrelas));
  const [{ s }] = await rows(`select public.painel_sistema() s`);
  if (s.crescimento.length !== 14 || !(s.auditoria.registros_24h > 0)) throw new Error(JSON.stringify(s.auditoria));
  if (JSON.stringify(s).includes('Fulano')) throw new Error('dado pessoal na saúde do sistema');

  await asUser(D);
  await expectError(`select public.painel_mapa()`, /equipe/);
  await expectError(`select public.painel_qualidade()`, /equipe/);
  await expectError(`select public.painel_sistema()`, /equipe/);
});

await test('seguro 88i: desligado, a corrida fica marcada sem seguro e nada vai para a fila', async () => {
  await seed();
  await newRide('completed');
  const ev = (await rows(`select kind, status from public.insurance_events order by id`)).map((e) => `${e.kind}/${e.status}`);
  if (ev.join() !== 'inicio/sem_integracao,fim/sem_integracao') throw new Error(ev.join());
  await asUser(S);
  const [{ i }] = await rows(`select public.painel_integracao_seguro() i`);
  if (i.ligada !== false || i.ultimos_30_dias.sem_integracao !== 2) throw new Error(JSON.stringify(i));
});

await test('seguro 88i: ligado, o robô pega, devolve e tenta de novo até 5 vezes', async () => {
  await seed();
  await db.exec(`update public.insurance_config set enabled = true`);
  const corrida = await newRide('in_progress');
  await db.query(`update public.rides set status = 'cancelled', cancel_reason = 'motorista: pneu furado' where id = $1`, [corrida]);
  const ev = (await rows(`select kind, status, environment from public.insurance_events order by id`)).map((e) => `${e.kind}/${e.status}/${e.environment}`);
  if (ev.join() !== 'inicio/pendente/sandbox,interrompida/pendente/sandbox') throw new Error(ev.join());

  // Equipe e motorista não chamam o robô.
  await asUser(S);
  await expectError(`select * from public.seguro_pegar_eventos()`, /permission denied|service_role/);
  await asUser(null, 'service_role');
  const lote = await rows(`select * from public.seguro_pegar_eventos(10)`);
  if (lote.length !== 2 || lote[0].tipo !== 'inicio' || lote[0].corrida_id !== corrida || lote[0].cidade_ibge !== 3554102) {
    throw new Error(JSON.stringify(lote));
  }
  if ((await rows(`select * from public.seguro_pegar_eventos(10)`)).length !== 0) throw new Error('pegou duas vezes');
  const [{ ok }] = await rows(`select public.seguro_registrar_resultado($1, true, 'apolice-1', 123) ok`, [lote[0].evento_id]);
  const [{ falha }] = await rows(`select public.seguro_registrar_resultado($1, false, null, null, null, 'timeout') falha`, [lote[1].evento_id]);
  if (ok !== 'enviado' || falha !== 'pendente') throw new Error(`${ok} ${falha}`);
  for (let n = 0; n < 4; n++) {
    const [e] = await rows(`select * from public.seguro_pegar_eventos(10)`);
    await rows(`select public.seguro_registrar_resultado($1, false, null, null, null, 'timeout')`, [e.evento_id]);
  }
  await asAdmin();
  const [{ status }] = await rows(`select status from public.insurance_events where id = $1`, [lote[1].evento_id]);
  if (status !== 'erro') throw new Error(`depois de 5 tentativas: ${status}`);

  await asUser(S); // suporte não reenvia
  await expectError(`select public.seguro_reenviar_erros()`, /ops ou admin/);
  await db.exec(`update public.insurance_config set enabled = false`); // RLS: só admin muda; aqui não altera nada
  await asAdmin();
  const [{ enabled }] = await rows(`select enabled from public.insurance_config`);
  if (enabled !== true) throw new Error('suporte desligou o seguro');
});

// ---------------------------------------------------------------------------
// Pagamento pelo VMob Pay (migration 20261202183929)
// ---------------------------------------------------------------------------

// Liga para todos (pilot_only = false); os testes do piloto ligam do jeito deles.
async function ligarPay(extra = '') {
  await asAdmin();
  await db.exec(`update public.pay_config set enabled = true, pilot_only = false ${extra}`);
}

async function aplicar(id, estado) {
  await asUser(null, 'service_role');
  const [{ r }] = await rows(`select public.pay_aplicar($1, $2::jsonb) r`, [id, JSON.stringify(estado)]);
  return r;
}

let avisoN = 0;
async function enviarAviso(type, data, occurred_at = new Date().toISOString(), event_id = null) {
  avisoN++;
  const ev = { event_id: event_id ?? `00000000-0000-4000-8000-${String(avisoN).padStart(12, '0')}`, type, occurred_at, data };
  await asUser(null, 'service_role');
  const [{ r }] = await rows(`select public.pay_aviso($1::jsonb) r`, [JSON.stringify(ev)]);
  return { r, ev };
}

// Pedido pago (Pix com held ou dinheiro aberto) e, se pedido, aceito pelo motorista D.
async function corridaPaga(forma = 'pix', aceitar = true) {
  await asUser(P);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', forma));
  await aplicar(id, forma === 'pix'
    ? { pay_reference: 'pr_teste', pay_status: 'held', version: 2 }
    : { pay_reference: 'pr_teste', pay_status: 'open', version: 1 });
  await asAdmin();
  if (aceitar) {
    await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
    await asUser(D);
    await db.exec(`select public.aceitar_corrida('${id}')`);
    await asAdmin();
  }
  return id;
}

async function fechamento(id, op) {
  await asAdmin();
  const [o] = await rows(`select * from public.pay_outbox where ride_id = $1 and op = $2`, [id, op]);
  return o ? { ...o, corpo: JSON.parse(o.body) } : null;
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

await test('pagamento: desligado, o pedido segue como antes e nada vai ao Pay', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));
  await asAdmin();
  const [r] = await rows(`select status, payment_method, offered_at from public.rides where id = $1`, [id]);
  if (r.status !== 'requested' || r.payment_method !== null || !r.offered_at) throw new Error(JSON.stringify(r));
  await asUser(P);
  await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
  await asAdmin();
  const [c] = await rows(`select cancelled_by, cancel_kind from public.rides where id = $1`, [id]);
  if (c.cancelled_by !== 'passenger' || c.cancel_kind !== 'cancel') throw new Error(JSON.stringify(c));
  const [{ n }] = await rows(`select count(*)::int n from public.pay_outbox`);
  if (n !== 0) throw new Error('mandou fechamento com a integração desligada');
});

await test('pagamento: Pix espera o pagamento e só vai ao motorista depois do held', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  await asUser(P);
  await expectError(pedido(), /forma de pagamento/);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));
  const [{ atual }] = await rows(`select public.minha_corrida_atual() as atual`);
  if (atual !== id) throw new Error('passageiro não acha a corrida esperando o Pix');
  await expectError(pedido(4, 10, 'Taubaté', 'pix'), /em andamento/);

  await asAdmin();
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
  await asUser(D);
  const [{ antes }] = await rows(`select public.corridas_disponiveis() as antes`);
  if (antes.length !== 0) throw new Error('corrida sem Pix pago foi ao motorista');
  await expectError(`select public.aceitar_corrida('${id}')`, /já foi aceita|cancelada/);

  if (await aplicar(id, { pay_reference: 'pr_1', pay_status: 'pending', version: 1 }) !== 'aplicado') throw new Error('pending');
  if (await aplicar(id, { pay_reference: 'pr_1', pay_status: 'pending', version: 1 }) !== 'antigo') throw new Error('version repetida');
  const { r } = await enviarAviso('ride.payment_updated', { ride_id: id, pay_reference: 'pr_1', pay_status: 'held', version: 2 });
  if (r !== 'aplicado') throw new Error(r);

  await asAdmin();
  const [c] = await rows(`select status, pay_status, pay_version, pay_reference, offered_at from public.rides where id = $1`, [id]);
  if (c.status !== 'requested' || c.pay_status !== 'held' || c.pay_version !== 2 || c.pay_reference !== 'pr_1' || !c.offered_at) {
    throw new Error(JSON.stringify(c));
  }
  await asUser(D);
  const [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 1 || lista[0].id !== id || lista[0].pagamento !== 'pix') throw new Error(JSON.stringify(lista));
  await asUser(P);
  const [{ m }] = await rows(`select public.minha_corrida($1) m`, [id]);
  if (m.pagamento !== 'pix' || m.pagamento_status !== 'held') throw new Error(JSON.stringify(m));
});

await test('pagamento: Pix vencido encerra o pedido sem taxa e avisa o Pay', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  await asUser(P);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));
  await aplicar(id, { pay_reference: 'pr_1', pay_status: 'pending', version: 1 });
  await enviarAviso('ride.payment_updated', { ride_id: id, pay_reference: 'pr_1', pay_status: 'expired', version: 2 });
  await asAdmin();
  const [c] = await rows(`select status, cancelled_by, pay_status from public.rides where id = $1`, [id]);
  if (c.status !== 'cancelled' || c.cancelled_by !== 'system' || c.pay_status !== 'expired') throw new Error(JSON.stringify(c));
  const { corpo } = await fechamento(id, 'cancel');
  if (corpo.kind !== 'cancel' || corpo.cancelled_by !== 'system' || corpo.items.length !== 0
      || corpo.driver_id !== null || !ISO_UTC.test(corpo.cancelled_at)) throw new Error(JSON.stringify(corpo));
});

await test('pagamento: concluída manda o preço fechado, com o mesmo corpo em toda tentativa', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const id = await corridaPaga('pix');
  await asUser(D);
  await db.exec(`select public.iniciar_corrida('${id}')`);
  await db.exec(`select public.concluir_corrida('${id}')`);
  const o = await fechamento(id, 'complete');
  const [{ preco }] = await rows(`select quoted_price_cents preco from public.rides where id = $1`, [id]);
  if (o.corpo.driver_id !== D || !ISO_UTC.test(o.corpo.completed_at)
      || JSON.stringify(o.corpo.items) !== JSON.stringify([{ kind: 'fare', amount_cents: preco }])) {
    throw new Error(o.body);
  }

  await asUser(null, 'service_role');
  const lote = await rows(`select * from public.pay_fila_pegar(10)`);
  if (lote.length !== 1 || lote[0].corpo !== o.body || lote[0].operacao !== 'complete') throw new Error(JSON.stringify(lote));
  if ((await rows(`select * from public.pay_fila_pegar(10)`)).length !== 0) throw new Error('pegou duas vezes');
  const [{ r1 }] = await rows(`select public.pay_fila_resultado($1, 503, '{"error":"not_configured"}') r1`, [lote[0].fila_id]);
  if (r1 !== 'pendente') throw new Error(r1);
  if ((await rows(`select * from public.pay_fila_pegar(10)`)).length !== 0) throw new Error('repetiu antes da espera');

  await asAdmin();
  await db.exec(`update public.pay_outbox set next_try_at = now() - interval '1 second'`);
  await asUser(null, 'service_role');
  const [de_novo] = await rows(`select * from public.pay_fila_pegar(10)`);
  if (de_novo.corpo !== o.body || de_novo.request_id !== lote[0].request_id || de_novo.tentativa !== 2) throw new Error(JSON.stringify(de_novo));
  const [{ r2 }] = await rows(`select public.pay_fila_resultado($1, 200, $2::jsonb) r2`,
    [de_novo.fila_id, JSON.stringify({ pay_reference: 'pr_teste', pay_status: 'settled', version: 3 })]);
  if (r2 !== 'feito') throw new Error(r2);
  await asAdmin();
  const [c] = await rows(`select pay_status, pay_version from public.rides where id = $1`, [id]);
  if (c.pay_status !== 'settled' || c.pay_version !== 3) throw new Error(JSON.stringify(c));
});

await test('pagamento: recusa do Pay (422) não repete e aparece para a equipe', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const id = await corridaPaga('cash', false);
  await asUser(P);
  await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
  await asUser(null, 'service_role');
  const [f] = await rows(`select * from public.pay_fila_pegar(10)`);
  const [{ r }] = await rows(`select public.pay_fila_resultado($1, 422, '{"error":"fee_exceeds_fare"}') r`, [f.fila_id]);
  if (r !== 'erro') throw new Error(r);
  if ((await rows(`select * from public.pay_fila_pegar(10)`)).length !== 0) throw new Error('repetiu um 422');

  await asUser(S);
  const [{ painel }] = await rows(`select public.painel_integracao_pagamento() painel`);
  if (!painel.ligada || painel.erros.length !== 1 || painel.erros[0].erro !== 'fee_exceeds_fare') throw new Error(JSON.stringify(painel));
  await expectError(`select public.pay_reenviar_erros()`, /ops ou admin/);
  await asAdmin();
  const [{ n }] = await rows(`select count(*)::int n from audit.log where table_name = 'pay_fechamento_recusado' and record_id = $1`, [id]);
  if (n !== 1) throw new Error('recusa sem registro na auditoria');
});

await test('pagamento: taxa de cancelamento só depois de 2 minutos ou com o motorista no local', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const casos = [
    ['logo depois do aceite', async () => {}, 'passageiro', []],
    ['depois de 2 minutos', async (id) => db.exec(`update public.rides set accepted_at = now() - interval '3 minutes' where id = '${id}'`),
      'passageiro', [{ kind: 'cancel_fee', amount_cents: 500 }]],
    ['motorista no local', async (id) => { await asUser(D); await db.exec(`select public.cheguei_ao_embarque('${id}')`); await asAdmin(); },
      'passageiro', [{ kind: 'cancel_fee', amount_cents: 500 }]],
    ['motorista cancelou', async (id) => db.exec(`update public.rides set accepted_at = now() - interval '9 minutes' where id = '${id}'`),
      'motorista', []],
  ];
  for (const [nome, preparar, quem, itens] of casos) {
    const id = await corridaPaga('pix');
    await preparar(id);
    if (quem === 'passageiro') {
      await asUser(P);
      await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
    } else {
      await asUser(D);
      await db.exec(`select public.cancelar_corrida_motorista('${id}', 'Pneu furado')`);
    }
    const { corpo } = await fechamento(id, 'cancel');
    if (JSON.stringify(corpo.items) !== JSON.stringify(itens) || corpo.driver_id !== D || !ISO_UTC.test(corpo.accepted_at)) {
      throw new Error(`${nome}: ${JSON.stringify(corpo)}`);
    }
  }
});

await test('pagamento: no-show só com 10 minutos no local, com a espera a partir do 6º', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const id = await corridaPaga('pix');
  await asUser(D);
  await expectError(`select public.passageiro_nao_veio('${id}')`, /avise antes/);
  await asAdmin();
  await db.exec(`update public.rides set driver_arrived_at = now() - interval '7 minutes' where id = '${id}'`);
  await expectError(`update public.rides set driver_arrived_at = now() where id = '${id}'`, /já foi registrada/);
  await asUser(D);
  await expectError(`select public.passageiro_nao_veio('${id}')`, /10 minutos/);
  await expectError(`select public.cheguei_ao_embarque('${id}')`, /não está aguardando/);
  await asUser(P);
  await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);

  const outra = await corridaPaga('pix');
  await db.exec(`update public.rides set driver_arrived_at = now() - interval '12 minutes 30 seconds' where id = '${outra}'`);
  await asUser(D);
  await db.exec(`select public.passageiro_nao_veio('${outra}')`);
  const { corpo } = await fechamento(outra, 'cancel');
  const esperado = [{ kind: 'no_show_fee', amount_cents: 500 }, { kind: 'wait', amount_cents: 7 * 35 }];
  // Para o Pay vai 'system': 'driver' com taxa é recusado (422 driver_cancel_with_fee). Aqui, foi o motorista.
  if (corpo.kind !== 'no_show' || corpo.cancelled_by !== 'system' || !ISO_UTC.test(corpo.driver_arrived_at)
      || JSON.stringify(corpo.items) !== JSON.stringify(esperado)) throw new Error(JSON.stringify(corpo));
  await asAdmin();
  const [{ quem }] = await rows(`select cancelled_by quem from public.rides where id = $1`, [outra]);
  if (quem !== 'driver') throw new Error(`corrida encerrada por ${quem}`);
  const [{ s }] = await rows(`select private.status_do_parceiro('${D}') s`);
  if (s !== 'online') throw new Error(`motorista ficou ${s}`);
});

await test('pagamento: dinheiro respeita a pendência do passageiro e a pausa do motorista', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay(', cash_enabled = false');
  await asUser(P);
  await expectError(pedido(4, 10, 'Taubaté', 'cash'), /não está disponível/);
  await ligarPay(', cash_enabled = true');

  const t0 = '2026-12-02T18:00:00.000Z';
  await enviarAviso('passenger.pendings_updated', { passenger_id: P, total_cents: 500, cash_allowed: false, items: [] }, t0);
  await asUser(P);
  await expectError(pedido(4, 10, 'Taubaté', 'cash'), /pendência/);
  // Aviso mais antigo chega depois: não muda nada.
  await enviarAviso('passenger.pendings_updated', { passenger_id: P, total_cents: 0, cash_allowed: true, items: [] }, '2026-12-02T17:00:00.000Z');
  await asUser(P);
  await expectError(pedido(4, 10, 'Taubaté', 'cash'), /pendência/);
  await enviarAviso('passenger.pendings_updated', { passenger_id: P, total_cents: 0, cash_allowed: true, items: [] }, '2026-12-02T19:00:00.000Z');

  const id = await corridaPaga('cash', false);
  await enviarAviso('driver.cash_paused', { driver_id: D, balance_cents: -5020, limit_cents: 5000 });
  await asAdmin();
  await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
  await asUser(D);
  const [{ lista }] = await rows(`select public.corridas_disponiveis() as lista`);
  if (lista.length !== 0) throw new Error('corrida em dinheiro foi a motorista pausado');
  await expectError(`select public.aceitar_corrida('${id}')`, /pausadas/);
});

await test('pagamento: no Pix a taxa para no valor da corrida; em dinheiro ela segue inteira', async () => {
  const limitar = async (itens, teto) =>
    (await rows(`select private.limitar_taxas($1::jsonb, $2) l`, [JSON.stringify(itens), teto]))[0].l;
  const naoVeio = [{ kind: 'no_show_fee', amount_cents: 500 }, { kind: 'wait', amount_cents: 245 }];
  const casos = [
    [naoVeio, 1890, [500, 245]],
    [naoVeio, 745, [500, 245]],
    [naoVeio, 610, [500, 110]],
    [naoVeio, 500, [500]],
    [naoVeio, 55, [55]],
    [[], 55, []],
  ];
  await asAdmin();
  for (const [itens, teto, esperado] of casos) {
    const l = await limitar(itens, teto);
    if (JSON.stringify(l.map((i) => i.amount_cents)) !== JSON.stringify(esperado)
        || l.some((i, n) => i.kind !== itens[n].kind)) throw new Error(`${teto}: ${JSON.stringify(l)}`);
  }

  await seed();
  await cadastrarPassageiro();
  await ligarPiloto(55);
  for (const [forma, taxa] of [['pix', 55], ['cash', 500]]) {
    const id = await corridaPaga(forma);
    await asUser(P);
    const [{ antes }] = await rows(`select public.minha_corrida($1) antes`, [id]);
    if (antes.taxa_cents !== null) throw new Error('corrida aberta com taxa');
    await asAdmin();
    await db.exec(`update public.rides set accepted_at = now() - interval '3 minutes' where id = '${id}'`);
    await asUser(P);
    await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
    const [{ depois }] = await rows(`select public.minha_corrida($1) depois`, [id]);
    if (depois.taxa_cents !== taxa) throw new Error(`${forma}: passageiro viu taxa de ${depois.taxa_cents}`);
    const { corpo } = await fechamento(id, 'cancel');
    if (JSON.stringify(corpo.items) !== JSON.stringify([{ kind: 'cancel_fee', amount_cents: taxa }])) {
      throw new Error(`${forma}: ${JSON.stringify(corpo)}`);
    }
  }

  // Cancelar sem taxa: a tela não fala em cobrança.
  const gratis = await corridaPaga('pix');
  await asUser(P);
  await db.exec(`select public.cancelar_corrida('${gratis}', 'Mudei de planos')`);
  const [{ c }] = await rows(`select public.minha_corrida($1) c`, [gratis]);
  if (c.taxa_cents !== null) throw new Error(`cancelamento grátis com taxa de ${c.taxa_cents}`);
});

await test('pagamento: falha do servidor ou sem resposta tenta de novo por 24 horas; recusa não', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const id = await corridaPaga('pix');
  await asUser(D);
  await db.exec(`select public.cancelar_corrida_motorista('${id}', 'Pneu furado')`);
  const tentar = async (http) => {
    await asAdmin();
    await db.exec(`update public.pay_outbox set status = 'pendente', next_try_at = now() - interval '1 second'`);
    await asUser(null, 'service_role');
    const [f] = await rows(`select * from public.pay_fila_pegar(10)`);
    return (await rows(`select public.pay_fila_resultado($1, $2) r`, [f.fila_id, http]))[0].r;
  };
  for (const http of [null, 408, 429, 500, 502, 503, 504, 520, 522, 546]) {
    const r = await tentar(http);
    if (r !== 'pendente') throw new Error(`${http}: ${r}`);
  }
  for (const http of [400, 401, 403, 404, 409, 422]) {
    const r = await tentar(http);
    if (r !== 'erro') throw new Error(`${http}: ${r}`);
  }
  await asAdmin();
  await db.exec(`update public.pay_outbox set created_at = now() - interval '25 hours'`);
  const r = await tentar(520);
  if (r !== 'erro') throw new Error(`depois de 24 horas: ${r}`);
});

await test('pagamento: parte do motorista igual à do Pay, na oferta, na corrida e nos ganhos', async () => {
  await asAdmin();
  for (const [cents, parte] of [[0, 0], [1, 1], [2, 2], [6, 4], [55, 41], [305, 229], [745, 559], [1510, 1132], [1662, 1246], [1890, 1418]]) {
    const [{ v }] = await rows(`select private.parte_do_motorista($1) v`, [cents]);
    if (v !== parte || v !== parteDoMotorista(cents)) throw new Error(`${cents}: ${v}`);
  }
  await seed();
  await cadastrarPassageiro();
  let soma = 0;
  for (const [km, min] of [[4, 10], [3.1, 9], [5.3, 13]]) {
    await asUser(P);
    const [{ id }] = await rows(pedido(km, min));
    await asAdmin();
    const [{ preco }] = await rows(`select quoted_price_cents preco from public.rides where id = $1`, [id]);
    soma += parteDoMotorista(preco);
    await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [D]);
    await asUser(D);
    await db.exec(`select public.aceitar_corrida('${id}')`);
    const [{ m }] = await rows(`select public.minha_corrida_motorista() m`);
    if (m.parte_cents !== parteDoMotorista(preco)) throw new Error(`${preco}: ${m.parte_cents}`);
    await db.exec(`select public.iniciar_corrida('${id}')`);
    await db.exec(`select public.concluir_corrida('${id}')`);
  }
  const [{ g }] = await rows(`select public.meus_ganhos() g`);
  if (g.hoje.corridas !== 3 || g.hoje.parte_cents !== soma || g.semana.parte_cents !== soma) throw new Error(JSON.stringify({ g, soma }));
});

await test('pagamento: valor em aberto não se confunde com dinheiro desligado', async () => {
  await seed();
  await cadastrarPassageiro();
  const formas = async () => {
    await asUser(P);
    return (await rows(`select public.formas_de_pagamento() f`))[0].f;
  };
  await ligarPay(', cash_enabled = false');
  let f = await formas();
  if (!f.pix || f.dinheiro || f.pendencia !== false) throw new Error(`dinheiro desligado: ${JSON.stringify(f)}`);
  await ligarPay(', cash_enabled = true');
  await enviarAviso('passenger.pendings_updated', { passenger_id: P, total_cents: 500, cash_allowed: false, items: [] });
  f = await formas();
  if (!f.pix || f.dinheiro || f.pendencia !== true) throw new Error(`com pendência: ${JSON.stringify(f)}`);
});

await test('pagamento: o painel mostra a corrida encerrada com o dinheiro parado', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  const encerrar = async (forma, minutos) => {
    const id = await corridaPaga(forma, false);
    await asUser(P);
    await db.exec(`select public.cancelar_corrida('${id}', 'Mudei de planos')`);
    await asAdmin();
    await db.exec(`set session_replication_role = replica`);
    await db.exec(`update public.rides set finished_at = now() - interval '${minutos} minutes' where id = '${id}'`);
    await db.exec(`set session_replication_role = default`);
    return id;
  };
  const painel = async () => {
    await asUser(S);
    return (await rows(`select public.painel_integracao_pagamento() p`))[0].p;
  };
  if ((await painel()).total_paradas !== 0) throw new Error('parada sem corrida');
  await encerrar('pix', 3);
  if ((await painel()).total_paradas !== 0) throw new Error('mostrou antes da hora');
  const presa = await encerrar('pix', 25);
  let p = await painel();
  if (p.total_paradas !== 1 || p.paradas.length !== 1 || p.paradas[0].corrida !== presa || p.paradas[0].estado !== 'held'
      || p.paradas[0].forma !== 'pix' || p.paradas[0].situacao !== 'cancelled' || p.paradas[0].envio !== 'pendente') {
    throw new Error(JSON.stringify(p));
  }
  await aplicar(presa, { pay_reference: 'pr_teste', pay_status: 'refunded', version: 3 });
  p = await painel();
  if (p.total_paradas !== 0 || p.paradas.length !== 0) throw new Error('devolvida continuou parada');
});

await test('pagamento: aviso repetido não aplica duas vezes e corrida desconhecida é ignorada', async () => {
  await seed();
  await cadastrarPassageiro();
  await ligarPay();
  await asUser(P);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));
  const { r, ev } = await enviarAviso('ride.payment_updated', { ride_id: id, pay_reference: 'pr_1', pay_status: 'held', version: 2 });
  if (r !== 'aplicado') throw new Error(r);
  const repetido = await enviarAviso(ev.type, ev.data, ev.occurred_at, ev.event_id);
  if (repetido.r !== 'repetido') throw new Error(repetido.r);
  const atrasado = await enviarAviso('ride.payment_updated', { ride_id: id, pay_reference: 'pr_1', pay_status: 'pending', version: 1 });
  if (atrasado.r !== 'antigo') throw new Error(atrasado.r);
  const teste = await enviarAviso('ride.payment_updated', { ride_id: '7e570000-0000-4000-8000-000000000008', pay_status: 'cancelled', version: 2 });
  if (teste.r !== 'ignorado') throw new Error(teste.r);
  const novo = await enviarAviso('driver.withdrawal_hold_applied', { driver_id: D });
  if (novo.r !== 'desconhecido') throw new Error(novo.r);

  await asAdmin();
  const [c] = await rows(`select status, pay_status from public.rides where id = $1`, [id]);
  if (c.status !== 'requested' || c.pay_status !== 'held') throw new Error(JSON.stringify(c));
  const [{ n }] = await rows(`select count(*)::int n from public.pay_webhook_events`);
  if (n !== 3) throw new Error(`gravou ${n} avisos`);
});

await test('pagamento: pedido vencido é encerrado e entra na conferência', async () => {
  await seed();
  await asAdmin();
  const [{ sem_pix }] = await rows(`insert into public.rides (passenger_id, city_id, modal, status, payment_method, requested_at,
      quoted_price_cents, pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 'awaiting_payment', 'pix', now() - interval '25 minutes', 1890, 'padrao', 'clock', now()) returning id sem_pix`, [P]);
  const [{ sem_motorista }] = await rows(`insert into public.rides (passenger_id, city_id, modal, status, payment_method, offered_at,
      quoted_price_cents, pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 'requested', 'cash', now() - interval '16 minutes', 1890, 'padrao', 'clock', now()) returning id sem_motorista`, [X]);
  const [{ antiga }] = await rows(`insert into public.rides (passenger_id, city_id, modal, status, requested_at,
      quoted_price_cents, pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 'requested', now() - interval '2 hours', 1890, 'padrao', 'clock', now()) returning id antiga`, [S]);
  const [{ recente }] = await rows(`insert into public.rides (passenger_id, city_id, modal, status, payment_method,
      quoted_price_cents, pricing_band, pricing_reason, quoted_at)
    values ($1, 4, 'car', 'awaiting_payment', 'pix', 1890, 'padrao', 'clock', now()) returning id recente`, [D]);

  await asUser(null, 'service_role');
  const [{ n }] = await rows(`select public.pay_encerrar_vencidos() n`);
  if (n !== 3) throw new Error(`encerrou ${n}`);
  await asAdmin();
  const st = Object.fromEntries((await rows(`select id, status, cancel_reason from public.rides`)).map(r => [r.id, r]));
  if (st[sem_pix].status !== 'cancelled' || !st[sem_pix].cancel_reason.includes('pagamento')
      || st[sem_motorista].status !== 'cancelled' || !st[sem_motorista].cancel_reason.includes('nenhum motorista')
      || st[antiga].status !== 'cancelled' || !st[antiga].cancel_reason.includes('nenhum motorista')
      || st[recente].status !== 'awaiting_payment') throw new Error(JSON.stringify(st));
  // A antiga não tem pagamento: encerra igual, mas não vai ao Pay nem à conferência.
  const [{ c }] = await rows(`select count(*)::int c from public.pay_outbox where op = 'cancel'`);
  if (c !== 2) throw new Error(`${c} cancelamentos na fila`);

  await asUser(null, 'service_role');
  const conferir = (await rows(`select * from public.pay_para_conferir()`)).map(r => r.corrida_id).sort();
  if (JSON.stringify(conferir) !== JSON.stringify([sem_pix, sem_motorista].sort())) throw new Error(JSON.stringify(conferir));
  // Cancelamento de corrida que nunca chegou ao Pay: 404 encerra o envio e sai da conferência.
  const fila = await rows(`select * from public.pay_fila_pegar(10)`);
  for (const f of fila) {
    await rows(`select public.pay_fila_resultado($1, 404, '{"error":"ride_not_found"}')`, [f.fila_id]);
  }
  if ((await rows(`select * from public.pay_para_conferir()`)).length !== 0) throw new Error('404 continuou na conferência');
});

await test('sem motorista: pedido sem pagamento se encerra em 15 minutos e libera outro', async () => {
  await seed();
  await cadastrarPassageiro();
  await asUser(P);
  const [{ id }] = await rows(pedido());
  const encerrarComEspera = async (minutos) => {
    await asAdmin();
    await rows(`update public.rides set offered_at = now() - make_interval(mins => $2) where id = $1`, [id, minutos]);
    await asUser(null, 'service_role');
    const [{ n }] = await rows(`select public.pay_encerrar_vencidos() n`);
    await asUser(P);
    return n;
  };

  if (await encerrarComEspera(14) !== 0) throw new Error('encerrou antes do prazo');
  await expectError(pedido(), /em andamento/);
  if (await encerrarComEspera(16) !== 1) throw new Error('pedido vencido continuou aberto');

  const [{ c }] = await rows(`select public.minha_corrida($1) as c`, [id]);
  // Texto exato: a tela do passageiro (apps/vmob/src/app/corrida.tsx) o reconhece.
  if (c.status !== 'cancelled' || c.cancelada_por !== 'system'
      || c.motivo_cancelamento !== 'sistema: nenhum motorista aceitou') throw new Error(JSON.stringify(c));
  const [{ atual }] = await rows(`select public.minha_corrida_atual() as atual`);
  if (atual !== null) throw new Error('corrida encerrada continuou como atual');
  const [{ id: outra }] = await rows(pedido());
  if (!outra || outra === id) throw new Error('passageiro não conseguiu pedir de novo');

  await asAdmin();
  const [{ n }] = await rows(`select count(*)::int n from public.pay_outbox`);
  if (n !== 0) throw new Error('corrida sem pagamento avisou o Pay');
  const [log] = await rows(`select reason, new_data ->> 'status' status from audit.log
    where table_name = 'rides' and operation = 'UPDATE' and record_id = $1 order by id desc limit 1`, [id]);
  if (log.status !== 'cancelled' || !log.reason?.includes('sem motorista')) throw new Error(JSON.stringify(log));
});

await test('sem motorista: corrida aceita ou em andamento não se encerra', async () => {
  await seed();
  const id = await newRide('accepted');
  await rows(`update public.rides set offered_at = now() - interval '2 hours' where id = $1`, [id]);
  for (const status of ['accepted', 'in_progress']) {
    if (status !== 'accepted') await rows(`update public.rides set status = $2 where id = $1`, [id, status]);
    await asUser(null, 'service_role');
    const [{ n }] = await rows(`select public.pay_encerrar_vencidos() n`);
    await asAdmin();
    const [r] = await rows(`select status from public.rides where id = $1`, [id]);
    if (n !== 0 || r.status !== status) throw new Error(`${status}: encerrou ${n}, ficou ${r.status}`);
  }
});

await test('pagamento: só o robô chama o Pay e app nenhum lê as tabelas do pagamento', async () => {
  await seed();
  await cadastrarPassageiro();
  for (const uid of [P, D, S]) {
    await asUser(uid);
    await expectError(`select public.pay_aviso('{"event_id":"00000000-0000-4000-8000-000000000001","type":"x"}')`, /permission denied/);
    await expectError(`select public.pay_aplicar('${P}', '{}')`, /permission denied/);
    await expectError(`select * from public.pay_fila_pegar()`, /permission denied/);
    await expectError(`select public.pay_encerrar_vencidos()`, /permission denied/);
    await expectError(`select * from public.pay_flags`, /permission denied/);
    await expectError(`select * from public.pay_webhook_events`, /permission denied/);
  }
  await asUser(P);
  if ((await rows(`select * from public.pay_outbox`)).length !== 0 || (await rows(`select * from public.pay_config`)).length !== 0) {
    throw new Error('passageiro leu a configuração ou a fila');
  }
  await expectError(`select public.painel_integracao_pagamento()`, /equipe/);
  await asUser(S);
  await db.exec(`update public.pay_config set enabled = true`); // suporte: a RLS não deixa mudar
  await asAdmin();
  const [{ enabled }] = await rows(`select enabled from public.pay_config`);
  if (enabled !== false) throw new Error('suporte ligou o pagamento');
});

await test('pagamento: robô só entra com a chave do banco e só é chamado com trabalho', async () => {
  await seed();
  await cadastrarPassageiro();
  await asAdmin();
  const [{ chave }] = await rows(`select chave from private.pay_robo_chave`);
  if (!/^[0-9a-f]{64}$/.test(chave)) throw new Error('chave fora do formato');
  for (const uid of [P, D, S]) {
    await asUser(uid);
    await expectError(`select public.pay_robo_confere('${chave}')`, /permission denied/);
    await expectError(`select chave from private.pay_robo_chave`, /permission denied/);
  }
  await asUser(null, 'service_role');
  const confere = async (k) => (await rows(`select public.pay_robo_confere($1) ok`, [k]))[0].ok;
  if (await confere(chave) !== true) throw new Error('chave certa recusada');
  if (await confere(chave.slice(0, 63) + 'x') !== false || await confere('') !== false || await confere(null) !== false) {
    throw new Error('chave errada aceita');
  }

  await asAdmin();
  const trabalho = async (t) => (await rows(`select private.pay_robo_tem_trabalho($1) t`, [t]))[0].t;
  if (await trabalho('fila') || await trabalho('conferir')) throw new Error('robô chamado com o pagamento desligado');
  await ligarPay();
  if (await trabalho('fila')) throw new Error('fila vazia chamou o robô');
  if (!await trabalho('conferir')) throw new Error('conferência não chamada');
  await corridaPaga('pix');
  await asUser(D);
  await db.exec(`select public.cancelar_corrida_motorista((select id from public.rides order by requested_at desc limit 1), 'teste')`);
  await asAdmin();
  if (!await trabalho('fila')) throw new Error('fila com fechamento não chamou o robô');
});

// ---------------------------------------------------------------------------
// Piloto do pagamento (migration 20261202202053)
// ---------------------------------------------------------------------------

async function ligarPiloto(precoCents = 50, contas = [P, D]) {
  await asAdmin();
  await db.exec(`update public.pay_config set enabled = true, pilot_only = true, pilot_price_cents = ${precoCents ?? 'null'}`);
  for (const id of contas) await db.query(`insert into public.pay_pilot (profile_id) values ($1)`, [id]);
}

await test('piloto: só as contas do piloto pagam pelo Pay, com o preço de teste', async () => {
  await seed();
  await cadastrarPassageiro();
  await db.exec(`update public.profiles set full_name = 'João Lima', phone = '+5512991234568',
    birth_date = '1985-01-10', city_id = 4 where id = '${X}'`);
  await ligarPiloto(50, [P]);

  // Fora do piloto: tudo como antes, sem forma de pagamento e preço normal.
  await asUser(X);
  const [{ f: fx }] = await rows(`select public.formas_de_pagamento() f`);
  if (fx.ativo || fx.pix || fx.piloto || fx.preco_de_teste_cents !== null) throw new Error(JSON.stringify(fx));
  const [{ c: cx }] = await rows(`select public.cotar_corrida(${ORIGEM[0]}, ${ORIGEM[1]}, ${DESTINO[0]}, ${DESTINO[1]}, 4, 10) c`);
  if (cx.teste !== false || cx.preco_cents <= 50) throw new Error(JSON.stringify(cx));
  const [{ id: idx }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));

  // No piloto: exige a forma, cobra R$ 0,50 e marca a corrida.
  await asUser(P);
  const [{ f }] = await rows(`select public.formas_de_pagamento() f`);
  if (!f.ativo || !f.pix || !f.dinheiro || !f.piloto || f.preco_de_teste_cents !== 50) throw new Error(JSON.stringify(f));
  const [{ c }] = await rows(`select public.cotar_corrida(${ORIGEM[0]}, ${ORIGEM[1]}, ${DESTINO[0]}, ${DESTINO[1]}, 4, 10) c`);
  if (c.teste !== true || c.preco_cents !== 50) throw new Error(JSON.stringify(c));
  await expectError(pedido(), /forma de pagamento/);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));

  await asAdmin();
  const [rx] = await rows(`select status, payment_method, pricing_reason from public.rides where id = $1`, [idx]);
  if (rx.status !== 'requested' || rx.payment_method !== null || rx.pricing_reason !== 'clock') throw new Error(JSON.stringify(rx));
  const [r] = await rows(`select status, payment_method, quoted_price_cents, pricing_reason from public.rides where id = $1`, [id]);
  if (r.status !== 'awaiting_payment' || r.payment_method !== 'pix' || r.quoted_price_cents !== 50 || r.pricing_reason !== 'pilot') {
    throw new Error(JSON.stringify(r));
  }

  // Sem preço de teste, o piloto paga o preço normal.
  await db.exec(`update public.pay_config set pilot_price_cents = null`);
  await asUser(P);
  const [{ c: c2 }] = await rows(`select public.cotar_corrida(${ORIGEM[0]}, ${ORIGEM[1]}, ${DESTINO[0]}, ${DESTINO[1]}, 4, 10) c`);
  if (c2.teste !== false || c2.preco_cents !== cx.preco_cents) throw new Error(JSON.stringify(c2));
});

await test('piloto: corrida de teste só vai a motorista do piloto', async () => {
  await seed();
  await cadastrarPassageiro();
  const [fora] = await maisMotoristas(1);
  await ligarPiloto(50, [P, D]);
  await asUser(P);
  const [{ id }] = await rows(pedido(4, 10, 'Taubaté', 'pix'));
  await aplicar(id, { pay_reference: 'pr_piloto', pay_status: 'held', version: 1 });
  await asAdmin();
  for (const m of [D, fora]) await db.query(`insert into public.shift_events (partner_id, status) values ($1, 'online')`, [m]);

  await asUser(fora);
  const [{ l: lf }] = await rows(`select public.corridas_disponiveis() l`);
  if (lf.some((x) => x.id === id)) throw new Error('motorista fora do piloto viu a corrida de teste');
  await expectError(`select public.aceitar_corrida('${id}')`, /não está disponível/);

  await asUser(D);
  const [{ l }] = await rows(`select public.corridas_disponiveis() l`);
  const item = l.find((x) => x.id === id);
  if (!item || item.teste !== true || item.preco_cents !== 50 || item.pagamento !== 'pix') throw new Error(JSON.stringify(l));
  await db.exec(`select public.aceitar_corrida('${id}')`);

  // Fechamento ao Pay com o preço de teste, igual ao aberto.
  await db.exec(`select public.iniciar_corrida('${id}')`);
  await db.exec(`select public.concluir_corrida('${id}')`);
  const o = await fechamento(id, 'complete');
  if (o.corpo.items[0].amount_cents !== 50) throw new Error(o.body);
});

await test('piloto: só admin inclui contas; suporte lê; passageiro não vê', async () => {
  await seed();
  await asUser(P);
  await expectError(`insert into public.pay_pilot (profile_id) values ('${P}')`, /row-level security/);
  await asUser(S);
  await expectError(`insert into public.pay_pilot (profile_id) values ('${P}')`, /row-level security/);
  await asAdmin();
  await equipe('admin');
  await asUser(O);
  await db.exec(`insert into public.pay_pilot (profile_id) values ('${P}')`);
  await db.exec(`update public.pay_config set pilot_price_cents = 50`);
  await expectError(`update public.pay_config set pilot_price_cents = 501`, /check constraint/);
  await asUser(S);
  const lidas = await rows(`select profile_id, added_by from public.pay_pilot`);
  if (lidas.length !== 1 || lidas[0].added_by !== O) throw new Error(JSON.stringify(lidas));
  await asUser(P);
  if ((await rows(`select * from public.pay_pilot`)).length !== 0) throw new Error('passageiro viu a lista do piloto');
  await asAdmin();
  const [{ n }] = await rows(`select count(*)::int n from audit.log where table_name = 'pay_pilot'`);
  if (n !== 1) throw new Error(`auditoria: ${n}`);
});

// ---------------------------------------------------------------------------
// Abono de jornada (03/12/2026)
// ---------------------------------------------------------------------------

await test('abono: período abonado não conta para as 12 horas e libera o motorista', async () => {
  await seed();
  // Preso "Em corrida" por 20 horas, como o motorista do piloto em 02/12/2026.
  await jornada([
    ['on_ride', "now() - interval '21 hours'"],
    ['offline', "now() - interval '1 hour'"],
  ]);
  let j = await situacao('now()');
  if (j.bloqueio === 'nenhum') throw new Error('sem abono deveria estar bloqueado');
  await equipe('ops');
  await asUser(O);
  await rows(`select public.abonar_jornada($1, now() - interval '21 hours', now() - interval '1 hour', 'preso em corrida por defeito')`, [D]);
  await asAdmin();
  j = await situacao('now()');
  if (j.segundos_24h !== 0 || j.bloqueio !== 'nenhum') throw new Error(JSON.stringify(j));
  await db.exec(`insert into public.shift_events (partner_id, status) values ('${D}', 'online')`);
});

await test('abono: desconta só a parte abonada e acerta o horário de liberação', async () => {
  await seed();
  await jornada([
    ['online',  "timestamptz '2026-11-20 06:00-03'"],
    ['offline', "timestamptz '2026-11-20 20:00-03'"],
  ]);
  // 2 horas abonadas no meio do turno: sobram 12 horas.
  await db.exec(`insert into public.shift_credits (partner_id, starts_at, ends_at, reason)
                 values ('${D}', '2026-11-20 10:00-03', '2026-11-20 12:00-03', 'teste')`);
  const [{ s }] = await rows(`select private.segundos_trabalhados($1, '2026-11-20 00:00-03', '2026-11-21 00:00-03') s`, [D]);
  if (s !== 12 * 3600) throw new Error(`somou ${s}s`);
  const j = await situacao("timestamptz '2026-11-21 05:00-03'");
  if (j.bloqueio === 'nenhum') throw new Error('deveria seguir bloqueado com 12 horas');
  // Limite diário solta às 06:00:01; o descanso de 11 h depois das 20:00 segura até 07:00.
  if (j.bloqueio !== 'descanso' || !(await mesmoInstante(j.liberado_em, "timestamptz '2026-11-21 07:00-03'"))) {
    throw new Error(`horário de liberação errado: ${j.liberado_em}`);
  }
});

await test('abono: só operações registra, nada no futuro, somente inclusão e auditado', async () => {
  await seed();
  await asUser(S);
  await expectError(`select public.abonar_jornada('${D}', now() - interval '2 hours', now() - interval '1 hour', 'suporte tentando')`, /operações/);
  await asUser(D);
  await expectError(`select public.abonar_jornada('${D}', now() - interval '2 hours', now() - interval '1 hour', 'eu mesmo')`, /operações/);
  await expectError(`insert into public.shift_credits (partner_id, starts_at, ends_at, reason) values ('${D}', now() - interval '2 hours', now(), 'direto')`, /permission denied|row-level security/);
  await asAdmin();
  await equipe('ops');
  await asUser(O);
  await expectError(`select public.abonar_jornada('${D}', now(), now() + interval '1 hour', 'adiantado')`, /já passou/);
  await expectError(`select public.abonar_jornada('${P}', now() - interval '2 hours', now() - interval '1 hour', 'passageiro')`, /motorista/);
  await rows(`select public.abonar_jornada($1, now() - interval '2 hours', now() - interval '1 hour', 'defeito do sistema')`, [D]);
  await asUser(D);
  const meus = await rows(`select created_by from public.shift_credits`);
  if (meus.length !== 1 || meus[0].created_by !== O) throw new Error(JSON.stringify(meus));
  await asUser(P);
  if ((await rows(`select * from public.shift_credits`)).length !== 0) throw new Error('passageiro viu abono');
  await asAdmin();
  await expectError(`delete from public.shift_credits`, /somente inclusão/);
  await expectError(`update public.shift_credits set reason = 'outro'`, /somente inclusão/);
  const [{ n }] = await rows(`select count(*)::int n from audit.log where table_name = 'shift_credits'`);
  if (n !== 1) throw new Error(`auditoria: ${n}`);
});

console.log(`\n${passed} passaram, ${failures.length} falharam.`);
process.exit(failures.length ? 1 : 0);
