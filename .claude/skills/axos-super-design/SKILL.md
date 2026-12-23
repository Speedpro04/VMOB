---
name: axos-super-design
description: Sistema completo de design da Axos Hub para criar, revisar e melhorar telas, apps, painéis, componentes, protótipos, ícones, logos, landing pages, artes e documentos visuais dos produtos Axos (VMob, VMob Driver, VMob Express Parceiro e VMob-Pay). Use sempre que o pedido envolver UI, UX, layout, cor, tipografia, tokens, identidade visual, mockup, wireframe, tela de app, design system, acessibilidade ou contraste, mesmo que o usuário não diga "design" e mesmo em pedidos curtos como "faz a tela de corrida", "melhora esse botão", "deixa mais bonito" ou "monta o painel". Inclui padrões de apps de mobilidade, auditoria automática de contraste e de regras da marca, exportação de tokens para React Native e Flutter e o uso das ferramentas ArtCraft (FigCraft, VectorCraft, PhotoCraft, DesignCraft).
---

# Axos Super Design

Esta skill junta as regras da marca Axos, o método de qualidade do repositório ARTDESIGN-AXOS e as ferramentas ArtCraft em um fluxo só. O objetivo é que qualquer tela saia coerente com a marca, utilizável na situação real de quem usa e verificada por script, não só "bonita no print".

## 1. Identifique o trabalho antes de desenhar

| Pedido | Camada visual | Leia antes de começar |
|---|---|---|
| Tela ou fluxo de VMob, Driver, Express, Corporation | Produto VMob | `references/vmob-tokens.md` e `references/mobilidade-ux.md` |
| Painel administrativo, SaaS, dashboard | Painel | `references/paineis-e-marca.md` |
| Landing page, marketing, redes sociais, material impresso | Marca | `references/paineis-e-marca.md` |
| Ícone ou logo | Marca e vetor | `references/paineis-e-marca.md` |
| Trabalho em arquivo `.figcraft` ou uso de FigCraft, VectorCraft, PhotoCraft, DesignCraft | Ferramenta | `references/artcraft.md` |
| Revisão de tela ou código existente | Depende do produto | Rode a auditoria da seção 6 primeiro; ela mostra onde olhar |

Se o produto não estiver claro, deduza pelo repositório e pela conversa. Pergunte só se a dedução mudar o resultado.

## 2. Regras fixas da marca

Estas regras vêm do `axos-design` e do PRD. Cada uma tem um motivo; use o motivo para decidir casos que a regra não cobre.

- **Cada zona tem uma paleta fixa, sem alternador de tema.** Na VMob (22/12/2026): cabeçalho no azul da logo (`bg`), centro gelo no passageiro (`claro-*`) e grafite no motorista (`canvas`). Painéis e o resto da Axos seguem escuros. Veja `references/vmob-tokens.md`.
- **Painéis e produtos usam Inter** (decisão do fundador em 23/11/2026; antes Archivo). Pesos 400, 500 e 600. O "negrito sem exagero" da marca significa que 600 é o teto, e peso fino demais perde nitidez em tela escura.
- **Raio de borda de 5px** na base Axos. Na VMob (23/11/2026): **6px** nos blocos junto das bordas da tela (cards, listas, avisos, folhas) e **3px** nos itens dentro deles (botões, campos, chips), pelos tokens `radius-bloco` e `radius-item`. Só avatar e marcador de mapa, que são redondos por natureza, fogem disso.
- **Poucas cores.** A hierarquia vem de tamanho, peso e espaço. A cor de ação aparece para indicar ação, não para decorar.
- **Sem emojis, em nenhum lugar.** Use ícones vetoriais com traço uniforme, cor via `currentColor`.
- **Contraste mínimo WCAG AA:** 4,5:1 para texto, 3:1 para texto grande, ícones e bordas funcionais.
- **Alvo de toque mínimo de 44px.** Para quem está ao volante ou de capacete, use 56px. O desenho pode ser menor que o alvo (o botão da VMob tem 47px), desde que o `hitSlop` complete a área de toque.
- **Tokens são a fonte única.** Não invente cor, fonte, raio ou espaço; veja a seção 3.
- **O nome é VMob, junto.** Em texto de interface, escreva VMob, VMob Driver, VMob Express. `v-mob` é só o identificador técnico.

Marca e marketing seguem outra camada: Cormorant Garamond e Montserrat, azul marinho `#0A2540` com acentos dourados. Não misture essa camada dentro do app.

## 3. De onde vêm os valores

Leia nesta ordem. Quem vem primeiro vence.

1. `axos-design/tokens/products/<produto>.tokens.json`: decisão aprovada do produto.
2. `assets/v-mob.proposta.tokens.json` (só VMob): preenche o que o repositório marca como pendente. É **proposta**, ainda sem aprovação do fundador.
3. `axos-design/tokens/axos.tokens.json`: base Axos.

Usou um valor da proposta? Diga isso na entrega, em uma linha. O fundador precisa saber o que ainda é provisório. Se faltar um valor em todas as fontes, proponha um, deixe claro que é novo e passe na auditoria de contraste; não o trate como definitivo.

Em código, referencie tokens por nome (`var(--axos-color-text)`, `tokens.color.text`) em vez de copiar o hex. Assim uma mudança aprovada chega a todas as telas.

## 4. Direção visual do produto

Para o VMob, a referência é um app de mobilidade regional, direto e confiável. O pedido é "tipo Uber e 99" no funcionamento, não na aparência: use os padrões consagrados do setor, mas nunca copie telas, nomes, ícones ou identidade dessas marcas.

- **Uma tarefa por tela e uma ação principal.** Na VMob, desde 22/12/2026, todo botão é verde da logo com texto azul (decisão do fundador); a hierarquia vem da ordem e da posição, com a ação principal primeiro. Evite mais de dois botões por tela.
- **O dado que decide vem primeiro.** Preço fechado para o passageiro; ganho e distância para o motorista. Eles ganham o maior peso visual da tela.
- **O mapa é a tela.** O conteúdo sobe em folhas inferiores e não esconde a informação geográfica de que a pessoa precisa.
- **A cor de ação nunca é alerta.** Aviso usa `warning` ou `danger`. Um bloco de alerta na cor do botão disputa atenção com o botão principal e ensina a pessoa a ignorar a cor de ação.
- **Superfícies em camadas, não sombras.** Separe `bg`, `surface` e `surface-raised` por tom. Sombra quase não aparece em fundo escuro.
- **Evite a cara genérica de IA:** gradiente roxo, vidro fosco, cards dentro de cards, ícones em círculos coloridos, títulos centralizados por hábito, texto de preenchimento e números inventados.

## 5. Fluxo de trabalho (PDCA)

Este é o ciclo de melhoria contínua da Axos, aplicado a cada entrega.

**Planejar.** Escreva em poucas linhas quem usa, em que situação (andando, dirigindo, à noite, com sol, com sinal ruim), qual é a tarefa e qual é o critério de aceite. Essa definição é o que separa uma tela para motorista de uma tela para administrador.

**Fazer.** Escolha a ferramenta na seção 7. Use conteúdo real do produto: valores da tabela de tarifas do PRD, nomes de cidades do Vale do Paraíba, regras de jornada. Desenhe todos os estados que a tela pode ter:

| Estado | Pergunta |
|---|---|
| Padrão | O que a pessoa vê com dados normais? |
| Carregando | Dá para manter a estrutura visível em vez de um spinner solto? |
| Vazio | O que explicar e qual ação oferecer? |
| Erro | O que aconteceu e como sair disso? |
| Sem conexão | O que continua funcionando? |
| Sucesso | Como confirmar sem interromper? |

Armadilhas que já apareceram ao entregar HTML:

- O atributo `hidden` não esconde elementos SVG. Use `display: none` por classe.
- `h1` a `h6`, `b` e `strong` vêm com peso 700 do navegador. Declare o peso, ou zere no início do CSS, para não passar do teto de 600.
- Um arquivo autocontido declara os tokens no `:root` e usa `var()` no resto.
- Inter por `<link>` do Google Fonts é dependência externa. Defina a alternativa `system-ui, sans-serif`, teste sem internet e avise na entrega.
- Se a entrega tiver um painel para alternar estados, deixe claro que ele fica fora do app.

**Verificar.** Rode os scripts da seção 6 e olhe o resultado renderizado, em tamanho de celular (390 x 844). O script não enxerga hierarquia nem alinhamento; só a imagem mostra isso. Corrija antes de entregar.

**Agir.** Se a entrega criou um padrão novo ou revelou um problema recorrente, registre em `axos-design/docs/melhorias/registro.md`. Toda mudança de padrão entra nesse registro, e tokens só mudam em `tokens/`, seguido de `node scripts/build-tokens.mjs`.

## 6. Auditoria automática

Os scripts ficam nesta skill e procuram `axos-design/tokens` a partir da pasta atual. Fora do VMOB, informe o caminho com `--tokens <pasta>`. Inclua `--proposta` enquanto os tokens pendentes da VMob não forem aprovados.

```bash
# Contraste de todos os pares de tokens do produto
node <skill>/scripts/audit-contrast.mjs --product v-mob --proposta

# Regras da marca em arquivos de UI: cor fora dos tokens, emoji, raio, fonte, peso, tema claro, toque
node <skill>/scripts/scan-ui.mjs --product v-mob --proposta <arquivo-ou-pasta>

# Tokens para o app: css, json, ts (React Native) ou dart (Flutter)
node <skill>/scripts/export-tokens.mjs --product v-mob --proposta --format ts --out tokens.ts
```

Erro precisa ser corrigido antes da entrega. Aviso exige julgamento: se ele for justificado, diga por quê.

## 7. Qual ferramenta usar

| Necessidade | Ferramenta |
|---|---|
| Tela que vira código agora | HTML/CSS ou o framework do projeto, com os tokens exportados |
| Explorar direções, protótipo clicável, validar com pessoas | Claude Design (`/design` no Claude Code); design system sincronizado com `/design-sync` |
| Arquivo editável de telas e componentes | FigCraft |
| Logo, ícone, ilustração | VectorCraft ou SVG escrito à mão seguindo a especificação de ícones |
| Mockup e tratamento de imagem | PhotoCraft |
| PDF, material impresso | DesignCraft |

As ferramentas ArtCraft estão em alpha e precisam estar instaladas. Confira com `command -v figcraft-cli`. Se não estiver instalada, siga com HTML/CSS ou SVG e diga isso na entrega; instalar ferramenta não é pré-requisito para entregar uma tela.

## 8. Texto de interface

- Português do Brasil, frases curtas, verbo na ação: "Confirmar corrida", não "OK".
- Fale do que a pessoa ganha ou precisa fazer, não do sistema.
- Dinheiro sempre como `R$ 13,80`, com vírgula, em numerais tabulares para os valores não dançarem.
- Horário em 24 h, no fuso `America/Sao_Paulo`.
- Mensagem de erro diz o que houve e o próximo passo. Nunca culpa a pessoa.
- Não invente regra de negócio. O que o PRD marca como "em aberto" (tarifa mínima, cancelamento, no-show, seguro) aparece como pendência na entrega, nunca como valor inventado na tela.

## 9. Checklist de entrega

Antes de dizer que terminou, confirme:

- [ ] Só usa tokens; valores de proposta estão sinalizados
- [ ] Paleta da zona certa (`usePaleta()`), sem emojis, poucas cores, botões verdes com texto azul, ação principal primeiro
- [ ] `audit-contrast` e `scan-ui` sem erros
- [ ] Resultado renderizado e conferido em 1x e 2x
- [ ] Estados de carregando, vazio, erro e sem conexão resolvidos
- [ ] Alvos de toque de 44px (56px para quem dirige)
- [ ] Nomes em kebab-case; exportes em SVG e PNG @2x quando aplicável; nada editado à mão em `exports/`
- [ ] Mudança de padrão registrada em `docs/melhorias/registro.md`

## 10. Como relatar

Termine com um resumo curto, nesta ordem:

1. O que foi criado e onde está.
2. O resultado da auditoria, com os números.
3. Quais valores ainda são proposta e quais regras do PRD ficaram pendentes.
4. O que não foi verificado, como teste em aparelho real ou sob sol.
