# AGENTS.md — VMob

Regras para qualquer agente de IA (Claude, Codex, Cursor e outros) que trabalhe neste repositório.

## Escopo

- Este repositório é **só da VMob e do VMob Pay**. Não cite, crie nem recupere outros produtos da Axos.
- "Axos Hub / Atlas Corporation" é a empresa dona. A **Solara** do PRD é a IA embutida na VMob e fica.
- O VMob Pay tem repositório (`VMOB-PAY`) e banco Supabase próprios (ref `odwmcqttpaunmferkrlu`, criado em 2026-11-13). Carteira, split, saques e fundo de 5% **nunca** entram no banco da VMob, e este repositório nunca acessa o banco do Pay: a integração é só pelo contrato (`docs/contrato-vmob.md` no VMOB-PAY).
- O painel operacional com gráficos financeiros (entrada, cidades, motoristas, passageiros, horários, reserva) mora no VMob Pay, não aqui. Fase 1 só para a equipe. Desde 25/11/2026 ele também mostra dados do motorista (online, folga, ficha curta), que a VMob entrega por `painel_motoristas`, nunca com o Pay lendo este banco.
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

## Estado do produto (25/11/2026)

- **No ar:** `https://vmob.online` (passageiro) e `https://motorista.vmob.online` (motorista), pelo EasyPanel, que publica o ramo `main` com o `Dockerfile` da raiz (cópia de `deploy/Dockerfile`). Passo a passo em `docs/deploy-easypanel.md`. Página de teste com os dois apps lado a lado: `https://vmob.online/teste.html` (no computador, `node tools/celular/servidor.mjs` em `localhost:8090`).
- **Acesso:** e-mail e senha, mínimo de 8 caracteres. E-mail sai pelo SMTP próprio desde 24/11/2026: Resend (plano grátis, 100 por dia) com o domínio `vmob.online` verificado na Hostinger, remetente `VMob <nao-responda@vmob.online>`. Criar conta pede um código de 6 números (modelo em `supabase/templates/confirmar-cadastro.html`), com "Confirm email" ligado no Supabase. "Esqueci minha senha" manda link. A confirmação do celular por WhatsApp ou SMS foi descartada em 24/11/2026: o código por e-mail basta.
- **Preço do carro** (`private.cotacao`, decisões do fundador): **com chuva** (Open-Meteo, lido a cada 10 min em `public.city_weather`; só conta com chance de chuva de 75% ou mais e 0,5 mm ou mais em 15 min, desde 24/11/2026) R$ 2,00/km e R$ 0,70/min em qualquer horário e distância; sem chuva: até 3 km R$ 2,00/km; madrugada (0h às 5h) R$ 1,90/km; acima de 15 km R$ 1,80/km na corrida inteira; de 3 a 15 km R$ 1,70/km; minuto R$ 0,35. Tarifa mínima, demanda e seguro seguem em aberto (PRD 3.7). O preço é sempre do servidor.
- **Pareamento:** o motorista aprovado vê e aceita corridas com embarque até 10 km da posição dele, em qualquer cidade liberada; sem posição recente, vale a cidade de cadastro. Jornada (12 h, 11 h de descanso, um dia de folga escolhido por semana, folga após 6 dias seguidos) imposta no banco.
- **Cidades liberadas:** Taubaté e Pindamonhangaba (Pinda liberada para teste do fundador).
- **Chat da corrida** (24/11/2026, migration `20261124000100`, aplicada em produção): tabela `ride_messages` e canal privado `ride:<id>` pelo Realtime, só com a corrida aceita ou em andamento; o banco espalha a mensagem, o app só grava. O celular do motorista sai por `contato_do_motorista`, só com a corrida ativa. Em aberto: mensagens rápidas do passageiro e prazo de guarda das mensagens.
- **Migrations aplicadas em produção pelo servidor `supabase` do `.mcp.json`** (autenticado em 02/12/2026; `apply_migration`, que pede a aprovação do fundador em cada aplicação). O histórico do Supabase só registra as 3 primeiras e as de 02/12/2026 em diante; as do meio foram coladas no SQL Editor, então confira os objetos no banco antes de mexer. O arquivo da migration usa a versão que o Supabase registrou.
- **Pagamento pelo VMob Pay, lado do banco** (02/12/2026, migration `20261202183929_pagamento_vmob_pay`, aplicada em produção e **desligada** em `pay_config`): estado `awaiting_payment` (a corrida Pix só vai aos motoristas depois do `held`), chegada do motorista, quem cancelou, no-show, taxas da política calculadas no banco, fila de saída `pay_outbox`, avisos `pay_webhook_events`, `pay_flags` (pendência do passageiro, dinheiro pausado do motorista) e encerramento automático do que venceu. Documentos do Pay: contrato 0.2, guia 1.1 e política de cancelamento (cópias em `C:\vmob-instrucoes`, fora do git). Edge Functions no ar desde 02/12/2026 (`supabase/functions/`, JWT desligado, cada uma confere por conta própria): `pay-app` (apps: abrir o Pix, estado, pendências, saldo e extrato, com a sessão do usuário), `pay-avisos` (avisos do Pay, assinatura HMAC; URL para o `VMOB_WEBHOOK_URL` do Pay: `https://perrnmuiqrgcsomsebzx.supabase.co/functions/v1/pay-avisos`) e `pay-robo` (fila a cada minuto e conferência de hora em hora, chamado pelo pg_cron com a chave de `private.pay_robo_chave`, migration `20261202185335_pay_robo`; só chama com o pagamento ligado). Segredos das funções: `PAY_API_KEY_ID`, `PAY_API_SECRET`, `PAY_WEBHOOK_KEYS` (`id:segredo`, separados por vírgula) e, opcional, `PAY_API_BASE`. Para publicar de novo: `deploy_edge_function` com `index.ts` e os arquivos de `_shared/`. Segredos gravados e avisos do Pay chegando com 200 desde 02/12/2026 (19:37 UTC).
- **Piloto do pagamento** (02/12/2026, migration `20261202202053_pagamento_piloto`, aplicada e ligada em 02/12/2026 com preço de R$ 0,55 para a conta do fundador e o motorista de teste): com `pay_config.enabled` ligado e `pilot_only` (padrão), o pagamento vale só para as contas de `pay_pilot` (passageiros e motoristas); `pilot_price_cents` fixa o preço das corridas do piloto (teste com dinheiro real, até R$ 5,00), marcadas com `pricing_reason = 'pilot'` e mostradas só a motoristas do piloto. `formas_de_pagamento()` diz ao app o que vale para a conta. Telas: passageiro escolhe Pix ou dinheiro, paga pelo QR (gerado no app com `qrcode-generator`) e acompanha devolução; motorista tem "Cheguei ao embarque", espera, "Passageiro não veio" (10 min), aviso de dinheiro ou Pix e saldo e extrato do Pay em Ganhos. Para liberar a todos: `pilot_only = false` e `pilot_price_cents = null`.
- **Tarifa de chuva ajustada** (24/11/2026, migration `20261124000200_chuva_ajuste`, aplicada em produção e conferida: leitura com chance de 64% ficou sem chuva).
- **Carro do motorista** (24/11/2026, migration `20261124000300_requisitos_do_veiculo`): até 15 anos de uso pelo ano do modelo, ar-condicionado e 4 portas, travados no envio e na aprovação; requisitos à vista no início do cadastro.
- **Regras de conduta** (25/11/2026, PRD 8.3): escada orientação, advertência, suspensão e exclusão; casos graves suspendem na hora; defesa de 7 dias; volta ao zero em 90 dias. Tela "Regras de conduta" no menu do VMob Driver. A equipe aplica à mão; nada é automático.
- **Folga escolhida** (25/11/2026, migration `20261125000100_folga_escolhida`, SQL em `supabase/sql-editor/`): semana de segunda a domingo, escolha na tela Jornada até segunda às 18h, sem escolha cai em terça ou quarta, mínimo de 30% dos motoristas da cidade trabalhando por dia (para cima, sempre 1 vaga), dia de folga trava o "Ficar online". `painel_motoristas` entrega online por cidade e por hora e a ficha curta, só para equipe ou `service_role`; "sem sinal" = sem posição há 3 min. Falta ligar ao painel do VMob Pay (caminho em aberto em `docs/painel-operacional.md` do Pay).
- **Seguro por corrida** (27/11/2026, PRD 3.2): seguradora **88i**, modalidade **pay-per-use**, custo em três partes iguais (passageiro, motorista e empresa). Valor, coberturas e forma de integração seguem em aberto. Desde 29/11/2026 o banco está pronto para ligar (migration `20261129000300_seguro_88i`): fila de eventos por corrida (início no embarque, fim, interrompida), integração desligada por padrão (corrida marcada "sem seguro emitido") e funções para o robô de envio. Falta a documentação da 88i para escrever a Edge Function; passo a passo em `docs/seguro-88i.md`. Dinheiro do seguro é do VMob Pay.
- **Painel operacional da VMob** (29/11/2026, migration `20261129000100_painel_operacional`, SQL em `supabase/sql-editor/`): app `apps/vmob-painel`, em `https://painel-operacional.vmob.online` (EasyPanel, `APP=vmob-painel`, desde 29/11/2026) e no computador com `npm run painel` (`localhost:8095`). No ar, pede antes uma senha extra do servidor (`PAINEL_USUARIO` e `PAINEL_SENHA` no Environment do EasyPanel; sem elas o contêiner não sobe) e fica fora do Google. Abas Pulso da rua (fila, demanda, chuva, jornada perto de 12 h, pedidos por hora), Mapa ao vivo (Mapbox), Motoristas (cotas, cadastros em análise, CNH, ocorrências de rua), Passageiros (chamados com histórico e reincidência), Seguro (base da cobrança 88i e sinistros, sem valor em reais até o PRD fechar o preço), Qualidade (notas, motivos, abaixo de 4,6) e Saúde do sistema (clima em dia, LGPD, crescimento, auditoria); migration `20261129000200_painel_seguro_e_alertas`. Só entra quem tem papel ativo em `public.staff` (support, ops, admin); o banco recusa o resto. Visual próprio, só do painel: barra lateral branca com a logo para fundo claro (`axos-design/brand/logos/vmob-logo-fundo-claro.jpg`, 29/11/2026) e detalhes em laranja, off-white e branco, raio de 3px em tudo, cinza médio nas bordas e **Arial** (os apps seguem com Inter e botão em pílula). Fora por falta de dado: taxa de aceite, validade do CRLV e da certidão, pico por bairro. Gráficos financeiros continuam só no Pay.
- **Pendente:** Play Store e App Store (build nativo, deep link de "Esqueci minha senha"), pagamento Pix pelo VMob Pay.

## Segredos

- `.env.local` fica fora do git. A chave `sb_secret_` (service_role) nunca vai para o app nem para o repositório.

## Idioma

- Documentos, commits e textos de interface em português do Brasil. O nome se escreve **VMob**.
