#!/usr/bin/env node
// Audita o contraste WCAG AA dos pares de tokens de um produto.
// Uso: node audit-contrast.mjs --product v-mob [--proposta] [--tokens <pasta>] [--json]
// Saida: 0 sem erros, 1 com pares reprovados, 2 erro de uso.
import { contrast, loadTokens, parseArgs, runCli } from './lib.mjs';

const TEXT = 4.5;
const UI = 3;
const SURFACES = ['bg', 'surface', 'surface-raised'];

function pairs() {
  const list = [];
  for (const surface of SURFACES) {
    for (const fg of ['text', 'text-muted', 'brand-white', 'danger', 'success', 'warning', 'info']) {
      list.push({ fg, bg: surface, min: TEXT, uso: 'texto' });
    }
    list.push({ fg: 'border-strong', bg: surface, min: UI, uso: 'borda funcional' });
    // O laranja de acao como texto vale so em bg e surface; em surface-raised e permitido como icone.
    list.push({ fg: 'action', bg: surface, min: surface === 'surface-raised' ? UI : TEXT, uso: surface === 'surface-raised' ? 'icone' : 'texto' });
    // O laranja da logo so vale como icone ou elemento grande.
    if (surface !== 'surface-raised') list.push({ fg: 'brand-orange', bg: surface, min: UI, uso: 'logo e icone' });
  }
  for (const action of ['action', 'action-hover', 'action-pressed']) {
    list.push({ fg: 'on-brand', bg: action, min: TEXT, uso: 'texto do botao' });
  }
  return list;
}

runCli(() => {
  const opts = parseArgs(process.argv.slice(2));
  const { flat, origin, pending } = loadTokens(opts);
  const color = name => flat[`color-${name}`];
  const results = [];
  const missing = new Set();

  for (const pair of pairs()) {
    const [fg, bg] = [color(pair.fg), color(pair.bg)];
    if (!fg) missing.add(pair.fg);
    if (!bg) missing.add(pair.bg);
    if (!fg || !bg) continue;
    const ratio = contrast(fg, bg);
    results.push({ ...pair, ratio: Number(ratio.toFixed(2)), ok: ratio >= pair.min, origem: `${origin[`color-${pair.fg}`]}/${origin[`color-${pair.bg}`]}` });
  }

  // Camadas vizinhas precisam se distinguir, mesmo sem exigencia formal da WCAG.
  const warnings = [];
  for (const [a, b] of [['bg', 'surface'], ['surface', 'surface-raised']]) {
    if (!color(a) || !color(b)) continue;
    const ratio = contrast(color(a), color(b));
    if (ratio < 1.2) warnings.push(`${a} e ${b} quase nao se distinguem (${ratio.toFixed(2)}:1)`);
  }

  const failed = results.filter(r => !r.ok);
  if (opts.json) {
    console.log(JSON.stringify({ results, failed: failed.length, warnings, missing: [...missing], pending }, null, 2));
  } else {
    for (const r of results) {
      console.log(`${r.ok ? 'ok  ' : 'ERRO'} ${r.ratio.toFixed(2).padStart(5)}:1 (min ${r.min})  ${r.fg} sobre ${r.bg}  [${r.uso}]`);
    }
    warnings.forEach(w => console.log(`aviso: ${w}`));
    if (missing.size) console.log(`aviso: tokens ausentes: ${[...missing].join(', ')}`);
    if (!opts.proposta) pending.forEach(p => console.log(`pendente: ${p}`));
    console.log(`\n${results.length} pares, ${failed.length} reprovado(s), ${warnings.length} aviso(s).`);
  }
  process.exit(failed.length ? 1 : 0);
});
