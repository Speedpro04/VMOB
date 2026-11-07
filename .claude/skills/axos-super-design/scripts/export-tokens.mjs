#!/usr/bin/env node
// Exporta os tokens ja combinados para o formato do app.
// Uso: node export-tokens.mjs --product v-mob [--proposta] --format css|json|ts|dart [--out <arquivo>] [--tokens <pasta>]
import { writeFileSync } from 'node:fs';
import { loadTokens, parseArgs, runCli } from './lib.mjs';

const GROUPS = ['font-size', 'line-height', 'color', 'font', 'radius', 'space', 'weight', 'size', 'motion'];

const camel = text => text.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const firstFont = value => value.split(',')[0].replace(/['"]/g, '').trim();

function split(key) {
  const group = GROUPS.find(g => key.startsWith(`${g}-`));
  return group ? [group, key.slice(group.length + 1)] : ['other', key];
}

function grouped(flat) {
  const out = {};
  for (const [key, value] of Object.entries(flat)) {
    const [group, name] = split(key);
    (out[camel(group)] ||= {})[camel(name)] = value;
  }
  return out;
}

// Em app nativo, px e ms viram numero, e a fonte vira uma familia so.
function native(group, value) {
  if (group === 'font') return firstFont(value);
  const unit = /^(-?\d*\.?\d+)(px|ms)$/.exec(value);
  if (unit) return Number(unit[1]);
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const safeKey = name => (/^[a-zA-Z_$]/.test(name) ? name : `s${name}`);

const formats = {
  css(flat) {
    const lines = Object.entries(flat).map(([key, value]) => `  --axos-${key}: ${value};`);
    return `:root {\n${lines.join('\n')}\n  color-scheme: dark;\n}\n`;
  },
  json(flat) {
    return `${JSON.stringify(grouped(flat), null, 2)}\n`;
  },
  ts(flat) {
    const tree = {};
    for (const [group, items] of Object.entries(grouped(flat))) {
      tree[group] = Object.fromEntries(Object.entries(items).map(([k, v]) => [safeKey(k), native(group, v)]));
    }
    return `// Gerado por axos-super-design. Nao edite a mao.\nexport const tokens = ${JSON.stringify(tree, null, 2)} as const;\n\nexport type Tokens = typeof tokens;\n`;
  },
  dart(flat) {
    const classes = [];
    for (const [group, items] of Object.entries(grouped(flat))) {
      const name = `Axos${group[0].toUpperCase()}${group.slice(1)}`;
      const fields = Object.entries(items).map(([key, raw]) => {
        const field = safeKey(key);
        const value = native(group, raw);
        if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) return `  static const Color ${field} = Color(0xFF${value.slice(1).toUpperCase()});`;
        if (typeof value === 'number') return `  static const double ${field} = ${Number.isInteger(value) ? `${value}.0` : value};`;
        return `  static const String ${field} = ${JSON.stringify(value).replace(/\$/g, '\\$')};`;
      });
      classes.push(`abstract final class ${name} {\n${fields.join('\n')}\n}`);
    }
    return `// Gerado por axos-super-design. Nao edite a mao.\nimport 'dart:ui';\n\n${classes.join('\n\n')}\n`;
  },
};

runCli(() => {
  const opts = parseArgs(process.argv.slice(2));
  const render = formats[opts.format];
  if (!render) throw new Error(`Formato invalido. Use: ${Object.keys(formats).join(', ')}.`);
  const { flat, origin } = loadTokens(opts);
  const output = render(flat);
  if (typeof opts.out === 'string') {
    writeFileSync(opts.out, output);
    const proposals = Object.values(origin).filter(o => o === 'proposta').length;
    console.log(`${opts.out}: ${Object.keys(flat).length} tokens (${proposals} de proposta).`);
  } else process.stdout.write(output);
});
