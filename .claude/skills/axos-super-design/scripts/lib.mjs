// Funcoes compartilhadas: leitura de argumentos e carga dos tokens em camadas.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Estas opcoes nao recebem valor; sem esta lista, a proxima palavra (um caminho) seria engolida.
const FLAGS = new Set(['proposta', 'json']);

export function parseArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { opts._.push(a); continue; }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (FLAGS.has(key) || next === undefined || next.startsWith('--')) opts[key] = true;
    else { opts[key] = next; i++; }
  }
  return opts;
}

function findTokensDir(explicit) {
  if (explicit) {
    const dir = resolve(explicit);
    if (existsSync(join(dir, 'axos.tokens.json'))) return dir;
    throw new Error(`axos.tokens.json nao encontrado em ${dir}`);
  }
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    for (const rel of ['axos-design/tokens', 'tokens']) {
      if (existsSync(join(dir, rel, 'axos.tokens.json'))) return join(dir, rel);
    }
    if (dirname(dir) === dir) break;
  }
  throw new Error('Pasta de tokens nao encontrada. Rode dentro do repositorio ou use --tokens <pasta>.');
}

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

function flatten(src) {
  const flat = {};
  for (const [group, items] of Object.entries(src)) {
    if (group.startsWith('_')) continue;
    for (const [key, token] of Object.entries(items)) flat[`${group}-${key}`] = token.value;
  }
  return flat;
}

// Ordem de precedencia: base < proposta < camada aprovada do produto.
export function loadTokens({ product, proposta, tokens } = {}) {
  const dir = findTokensDir(typeof tokens === 'string' ? tokens : undefined);
  const layers = [['base', flatten(readJson(join(dir, 'axos.tokens.json')))]];
  const proposalPath = join(SKILL_DIR, 'assets', `${product}.proposta.tokens.json`);
  if (proposta && product && existsSync(proposalPath)) layers.push(['proposta', flatten(readJson(proposalPath))]);
  let pending = [];
  if (product) {
    const path = join(dir, 'products', `${product}.tokens.json`);
    if (!existsSync(path)) throw new Error(`Produto sem camada de tokens: ${path}`);
    const src = readJson(path);
    pending = src._pendente || [];
    layers.push(['produto', flatten(src)]);
  }
  const flat = {};
  const origin = {};
  // Valores de todas as camadas, inclusive os sobrescritos: um CSS em camadas declara os dois.
  const declared = new Set();
  for (const [name, values] of layers) {
    for (const [key, value] of Object.entries(values)) {
      flat[key] = value;
      origin[key] = name;
      declared.add(String(value).toUpperCase());
    }
  }
  return { flat, origin, pending, dir, declared };
}

export function luminance(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function runCli(main) {
  try { main(); }
  catch (err) { console.error(`Erro: ${err.message}`); process.exit(2); }
}
