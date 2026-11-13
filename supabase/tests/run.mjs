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

console.log(`\n${passed} passaram, ${failures.length} falharam.`);
process.exit(failures.length ? 1 : 0);
