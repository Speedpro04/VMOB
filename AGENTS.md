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
- Layout (23/11/2026): cabeçalho no marinho `#091C40` (`bg`) com a logo à esquerda e o menu hambúrguer branco à direita, nos dois apps. O rodapé não tem faixa própria: o botão fica no fundo da área central, 10px acima da borda de baixo. A área central muda por app para eles ficarem bem distintos: **off-white** `#ECEAE4` no VMob (passageiro, tokens `claro-*`) e **grafite** `#1C2026` no VMob Driver (`canvas`). Use `Tela` ou `Cabecalho` e as cores de `usePaleta()`, nunca uma cor fixa de zona.
- Botão de ação: `action #CC4D01` com texto branco (`on-brand`, 4,54:1). É o `#D55101` pedido pelo fundador, fechado até passar no AA; o `#D55101` e o laranja da logo (`#D9500A`) reprovam com qualquer texto. Laranja como texto ou link usa `action-text` (`#FF751F`) na zona escura e `claro-action-text` (`#B34100`) na clara.
- Todo botão é laranja (`action`) com texto branco, em todas as telas, inclusive Cancelar, Voltar e Trocar (fundador, 23/11/2026). Botão em pílula (pontas arredondadas), com 47px de altura nos dois apps. No rodapé ocupa 75% da largura no celular e até 270px no tablet e no computador.
- Tipografia (23/11/2026): tamanhos +2px (corpo 17px, rótulo 16px, mínimo 14px) e um nível a mais de peso (corpo 500, rótulos e títulos 600, o teto da marca).
- Depois de mudar tokens: `node axos-design/scripts/build-tokens.mjs` e `node .claude/skills/axos-super-design/scripts/audit-contrast.mjs --product v-mob --proposta`.
- Sem modo claro e escuro alternável: cada zona tem uma paleta fixa. Sem emojis.
- Tipografia: **Inter** em todo o sistema (23/11/2026; antes Archivo), pesos 400, 500 e 600, embutida nos apps por `@expo-google-fonts/inter`.
- Raio (23/11/2026): **6px** nos blocos junto das bordas do celular (cards, listas, avisos, folha do mapa) e **3px** nos itens dentro deles (campos, opções, caixa de marcar); o botão é a exceção, em pílula. Use `tokens.radius.bloco` e `tokens.radius.item`.

## Segredos

- `.env.local` fica fora do git. A chave `sb_secret_` (service_role) nunca vai para o app nem para o repositório.

## Idioma

- Documentos, commits e textos de interface em português do Brasil. O nome se escreve **VMob**.
