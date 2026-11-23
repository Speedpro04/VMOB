# AGENTS.md — VMob

Regras para qualquer agente de IA (Claude, Codex, Cursor e outros) que trabalhe neste repositório.

## Escopo

- Este repositório é **só da VMob e do VMob Pay**. Não cite, crie nem recupere outros produtos da Axos.
- "Axos Hub / Atlas Corporation" é a empresa dona. A **Solara** do PRD é a IA embutida na VMob e fica.
- O VMob Pay tem repositório (`VMOB-PAY`) e banco Supabase próprios (ref `odwmcqttpaunmferkrlu`, criado em 2026-11-13). Carteira, split, saques e fundo de 5% **nunca** entram no banco da VMob, e este repositório nunca acessa o banco do Pay: a integração é só pelo contrato (`docs/contrato-vmob.md` no VMOB-PAY).
- O painel operacional com gráficos financeiros (entrada, cidades, motoristas, passageiros, horários, reserva) mora no VMob Pay, não aqui. Fase 1 só para a equipe.
- A referência de produto é `docs/prd.md` (PRD v3.1). Não invente regra de negócio: o que o PRD marca como "em aberto" continua em aberto.

## Backend (Supabase)

- Projeto exclusivo da VMob: **`perrnmuiqrgcsomsebzx`**. Antes de qualquer escrita no banco, confirme que o alvo é esse ref.
- Use só o servidor `supabase` do `.mcp.json`. **Nunca** use um conector Supabase de conta que liste outros projetos.
- O schema muda **só por migration** em `supabase/migrations/` (`AAAAMMDDHHMMSS_nome.sql`). Nada de alteração manual em produção.
- Toda tabela nova de negócio precisa de:
  1. RLS ligada e privilégios mínimos (revogue de `anon` e `authenticated`, conceda só o necessário);
  2. `select audit.enable('public.<tabela>')`;
  3. colunas com dado pessoal registradas em `audit.sensitive_columns`;
  4. teste em `supabase/tests/run.mjs`.
- Nunca altere `audit.log` nem `audit.checkpoints`, e nunca desligue os triggers deles.
- Antes de entregar uma mudança no banco: `cd supabase/tests && npm install && npm test` precisa passar.
- Controles de auditoria e ISO: `docs/backend/controles-iso.md`.

## Design

- A fonte é `axos-design/tokens/` mais a skill `.claude/skills/axos-super-design/`. Não invente cor, fonte ou raio.
- Logo oficial: `axos-design/brand/logos/vmob-logo-oficial.jpg`. Nas telas, use `vmob-logo-oficial-transparente.png` (mesmo traço e cores, sem o fundo marinho; 22/11/2026). Não redesenhe nem recolora.
- Fundo `#091C40` (desde 22/11/2026; o marinho da logo, `#0A1B44`, segue no texto do botão, `on-brand`). Botões e rota usam `action #FF751F`, **não** o laranja da logo (`#D9500A`), que reprova no contraste AA.
- Depois de mudar tokens: `node axos-design/scripts/build-tokens.mjs` e `node .claude/skills/axos-super-design/scripts/audit-contrast.mjs --product v-mob --proposta`.
- Dark mode único, Archivo, raio de 5px, sem emojis.

## Segredos

- `.env.local` fica fora do git. A chave `sb_secret_` (service_role) nunca vai para o app nem para o repositório.

## Idioma

- Documentos, commits e textos de interface em português do Brasil. O nome se escreve **VMob**.
