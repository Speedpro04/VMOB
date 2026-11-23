#!/usr/bin/env node
// Procura violacoes da marca Axos em arquivos de interface.
// Uso: node scan-ui.mjs --product v-mob [--proposta] [--tokens <pasta>] [--json] <arquivo-ou-pasta>...
// Saida: 0 sem erros (avisos sao permitidos), 1 com erros, 2 erro de uso.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadTokens, parseArgs, runCli } from './lib.mjs';

const EXTENSIONS = new Set(['.css', '.scss', '.html', '.htm', '.svg', '.js', '.jsx', '.ts', '.tsx', '.vue', '.dart', '.swift', '.kt']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'exports', '.next', '.expo']);
const FONTS = ['archivo', 'cormorant garamond', 'montserrat'];
const GENERIC_FONTS = ['system-ui', 'sans-serif', 'serif', 'inherit', 'initial', 'unset', 'var', '-apple-system', 'blinkmacsystemfont', 'monospace', 'ui-monospace'];
const EMOJI = /\p{Extended_Pictographic}/u;
const NOT_EMOJI = /[©®™←-⇿⌀-⏿■-◿☀-☄✓✔]/u;
const WEIGHT_NAMES = { thin: 100, extralight: 200, light: 300, bold: 700, bolder: 800, black: 900, extrabold: 800 };

function collect(paths) {
  const files = [];
  const walk = path => {
    const info = statSync(path);
    if (info.isDirectory()) {
      for (const name of readdirSync(path)) if (!SKIP_DIRS.has(name)) walk(join(path, name));
    } else if (EXTENSIONS.has(extname(path).toLowerCase())) files.push(path);
  };
  paths.forEach(walk);
  return files;
}

const expandHex = hex => (hex.length === 4 ? `#${[...hex.slice(1)].map(c => c + c).join('')}` : hex.slice(0, 7)).toUpperCase();

function checkLine(line, ctx, report) {
  const code = line.replace(/\/\*.*?\*\//g, '');

  for (const match of code.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
    // Ignora ancoras e ids de HTML, como href="#abc".
    if (/(href|xlink:href)=["']$/.test(code.slice(0, match.index))) continue;
    const hex = expandHex(match[0]);
    // A declaracao do proprio token, como --axos-color-bg: #0A1B44, e o lugar certo para o hex.
    if (/--axos-[\w-]+\s*:/.test(code) && ctx.declared.has(hex)) continue;
    if (ctx.palette.has(hex)) report('aviso', 'token-por-nome', `${match[0]} existe nos tokens; referencie pelo nome`);
    else report('erro', 'cor-fora-dos-tokens', `${match[0]} nao existe nos tokens`);
  }
  for (const match of code.matchAll(/\b0x[fF]{2}([0-9a-fA-F]{6})\b/g)) {
    const hex = `#${match[1].toUpperCase()}`;
    if (!ctx.palette.has(hex)) report('erro', 'cor-fora-dos-tokens', `${match[0]} nao existe nos tokens`);
  }
  for (const match of code.matchAll(/\brgba?\(|\bhsla?\(/g)) report('aviso', 'cor-fora-dos-tokens', `${match[0]}...) foge dos tokens`);

  const emoji = [...line].find(ch => EMOJI.test(ch) && !NOT_EMOJI.test(ch));
  if (emoji) report('erro', 'emoji', `emoji encontrado: ${emoji}`);

  for (const match of code.matchAll(/(?:border(?:-[a-z]+)*-radius|borderRadius|cornerRadius|rx)\s*[:=]\s*["'{(]*\s*([^;,}"'\n]+)/gi)) {
    const value = match[1].trim();
    if (/var\(|tokens?\.|radius/i.test(value)) continue;
    if (/^(50%|9{2,}\d*(px)?|100%)$/.test(value)) { report('aviso', 'raio', `raio redondo (${value}): so para avatar e marcador de mapa`); continue; }
    const numbers = [...value.matchAll(/(\d*\.?\d+)/g)].map(m => Number(m[1]));
    // 5px na base Axos; na VMob, 6px nos blocos e 3px nos itens (23/11/2026). Prefira os tokens.
    if (numbers.some(n => ![0, 3, 5, 6].includes(n))) report('erro', 'raio', `raio ${value}; use 5px (base), ou 6px em bloco e 3px em item na VMob`);
  }

  for (const match of code.matchAll(/font-?family\s*[:=]\s*([^;}\n]+)/gi)) {
    const families = match[1].split(',').map(f => f.replace(/["'`{}()]/g, '').trim().toLowerCase()).filter(Boolean);
    if (/var\(|tokens?\./i.test(match[1])) continue;
    // Expressao JS sem texto literal (ex.: familiaPorPeso[peso]): a fonte vem de uma tabela, nao de um nome solto.
    if (!/["'`]/.test(match[1]) && /^[A-Za-z_$][\w$.]*\[/.test(match[1].trim())) continue;
    const bad = families.filter(f => !FONTS.includes(f) && !GENERIC_FONTS.some(g => f.startsWith(g)));
    if (bad.length) report('erro', 'fonte', `fonte fora da marca: ${bad.join(', ')}`);
  }

  for (const match of code.matchAll(/font-?weight\s*[:=]\s*["'{]*\s*([a-z0-9]+)/gi)) {
    const raw = match[1].toLowerCase();
    if (raw === 'var' || raw === 'tokens' || raw === 'normal') continue;
    const value = Number(raw) || WEIGHT_NAMES[raw];
    if (value && (value > 600 || value < 400)) report('erro', 'peso', `peso ${match[1]}; use 400, 500 ou 600`);
  }

  if (/prefers-color-scheme:\s*light|data-theme=["']light|ThemeMode\.light|color-scheme:\s*light/i.test(code)) {
    report('erro', 'tema-claro', 'tema claro nao existe na marca');
  }
  if (/\bgradient\(/i.test(code)) report('aviso', 'gradiente', 'gradiente: confirme se e necessario');
  if (/backdrop-filter/i.test(code)) report('aviso', 'vidro', 'vidro fosco foge da direcao visual');
}

// Alvos de toque: olha regras CSS de botoes com altura menor que 44px.
function checkTouch(text, ctx, addAt) {
  for (const match of text.matchAll(/([^{}]*(?:btn|button)[^{}]*)\{([^}]*)\}/gi)) {
    const height = /(?:^|[;\s])(?:min-)?height\s*:\s*(\d+)px/i.exec(match[2]);
    if (height && Number(height[1]) < ctx.minTouch) {
      // O seletor capturado comeca no espaco depois da regra anterior; aponta para o primeiro caractere dele.
      addAt(match.index + match[1].search(/\S/), 'aviso', 'alvo-de-toque', `altura de ${height[1]}px; o minimo e ${ctx.minTouch}px`);
    }
  }
}

runCli(() => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts._.length) throw new Error('Informe ao menos um arquivo ou pasta.');
  const { flat, declared } = loadTokens(opts);
  const palette = new Set(Object.entries(flat)
    .filter(([key, value]) => key.startsWith('color-') && /^#/.test(value))
    .map(([, value]) => value.toUpperCase()));
  const ctx = { palette, declared, minTouch: 44 };

  const findings = [];
  const files = collect(opts._);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    text.split(/\r?\n/).forEach((line, index) => {
      checkLine(line, ctx, (level, rule, message) => findings.push({ file, line: index + 1, level, rule, message }));
    });
    checkTouch(text, ctx, (offset, level, rule, message) => {
      findings.push({ file, line: text.slice(0, offset).split('\n').length, level, rule, message });
    });
  }

  const errors = findings.filter(f => f.level === 'erro');
  if (opts.json) {
    console.log(JSON.stringify({ files: files.length, errors: errors.length, warnings: findings.length - errors.length, findings }, null, 2));
  } else {
    findings.forEach(f => console.log(`${f.level === 'erro' ? 'ERRO ' : 'aviso'} ${f.file}:${f.line} [${f.rule}] ${f.message}`));
    console.log(`\n${files.length} arquivo(s), ${errors.length} erro(s), ${findings.length - errors.length} aviso(s).`);
  }
  process.exit(errors.length ? 1 : 0);
});
