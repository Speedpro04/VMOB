# axos-design

Repositorio privado de artes da Axos Hub: identidade visual como dados, templates e artes de todos os produtos, com producao automatizavel por CLI/MCP e melhoria continua (PDCA).

## Estrutura
- `tokens/` identidade visual (cor, fonte, raio, espaco) e CSS gerado
- `brand/` logos e icones da marca
- `products/<produto>/src|exports` artes de cada produto
- `templates/` modelos reutilizaveis (social, documentos, kit de UI)
- `scripts/` render, tokens e controle de qualidade
- `docs/` ferramentas, checklist, melhoria continua, registro de melhorias
- `.claude/skills/axos-design/` regras para o Claude Code aplicar em todas as telas
- `.mcp.json` FigCraft, VectorCraft e PhotoCraft operados por agentes

## Camadas de tokens
Base Axos em `tokens/axos.tokens.json`; cada produto sobrescreve so o que difere em `tokens/products/<produto>.tokens.json` (gera `tokens/dist/<produto>.css`, usado com `data-product="<produto>"`). Hoje: `v-mob` e `axos-relatorios`.

## Comecar
```sh
node scripts/build-tokens.mjs
node scripts/check-assets.mjs
scripts/render.sh yachts-atlas
```
Instale as CLIs (ver `docs/ferramentas.md`) e ajuste `.mcp.json`.

## Pendencias
- Confirmar o hex do dourado em `tokens/axos.tokens.json`
- Definir grafite, verde e vermelho do Axos Relatorios e derivados do V Mob (o build lista os pendentes)
- Confirmar a lista de metodos de END em `brand/icons/end/end-methods.json`
- Inserir logos em `brand/logos`
