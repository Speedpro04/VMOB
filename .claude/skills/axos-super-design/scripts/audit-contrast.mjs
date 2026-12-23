#!/usr/bin/env node
// Audita o contraste WCAG AA dos pares de tokens de um produto.
// Uso: node audit-contrast.mjs --product v-mob [--proposta] [--tokens <pasta>] [--json]
// Saida: 0 sem erros, 1 com pares reprovados, 2 erro de uso.
import { contrast, loadTokens, parseArgs, runCli } from './lib.mjs';

const TEXT = 4.5;
const UI = 3;
// Zona escura: cabecalho e rodape no marinho (bg) e o centro do VMob Driver em grafite (canvas).
const SURFACES = ['bg', 'canvas', 'surface', 'surface-raised'];
// Zona clara: o centro do VMob passageiro em gelo (23/11/2026), tokens com prefixo claro-.
const SURFACES_CLARO = ['claro-canvas', 'claro-surface', 'claro-surface-raised'];

function pairsDaZona(surfaces, p, color) {
  const list = [];
  // Sem action-text, o produto ainda usa o proprio action como texto.
  const acaoTexto = color(`${p}action-text`) ? `${p}action-text` : 'action';
  for (const surface of surfaces) {
    const elevada = surface.endsWith('surface-raised');
    for (const fg of ['text', 'text-muted', 'danger', 'success', 'warning', 'info']) {
      list.push({ fg: p + fg, bg: surface, min: TEXT, uso: 'texto' });
    }
    if (!p) list.push({ fg: 'brand-white', bg: surface, min: TEXT, uso: 'texto' });
    list.push({ fg: p + 'border-strong', bg: surface, min: UI, uso: 'borda funcional' });
    // O laranja de acao como texto vale so no fundo e em surface; em surface-raised e permitido como icone.
    list.push({ fg: acaoTexto, bg: surface, min: elevada ? UI : TEXT, uso: elevada ? 'icone' : 'texto' });
    // O botao fica no rodape (bg) ou direto no fundo da zona (canvas), nunca sobre card. A WCAG 1.4.11
    // nao exige 3:1 do preenchimento quando o rotulo ja identifica o botao: vale o preenchimento ou o rotulo.
    if (/(^|-)(bg|canvas)$/.test(surface)) list.push({ fg: contrast(color('action'), color(surface)) >= UI ? 'action' : 'on-brand', bg: surface, min: UI, uso: 'botao sobre o fundo' });
    // O laranja da logo so vale como icone ou elemento grande.
    if (!elevada) list.push({ fg: 'brand-orange', bg: surface, min: UI, uso: 'logo e icone' });
  }
  return list;
}

function pairs(color) {
  const list = pairsDaZona(SURFACES, '', color);
  if (color('claro-canvas')) list.push(...pairsDaZona(SURFACES_CLARO, 'claro-', color));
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

  for (const pair of pairs(color)) {
    const [fg, bg] = [color(pair.fg), color(pair.bg)];
    if (!fg) missing.add(pair.fg);
    if (!bg) missing.add(pair.bg);
    if (!fg || !bg) continue;
    const ratio = contrast(fg, bg);
    results.push({ ...pair, ratio: Number(ratio.toFixed(2)), ok: ratio >= pair.min, origem: `${origin[`color-${pair.fg}`]}/${origin[`color-${pair.bg}`]}` });
  }

  // Camadas vizinhas precisam se distinguir, mesmo sem exigencia formal da WCAG.
  const warnings = [];
  for (const [a, b] of [['canvas', 'surface'], ['surface', 'surface-raised'], ['claro-canvas', 'claro-surface'], ['claro-surface', 'claro-surface-raised']]) {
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
