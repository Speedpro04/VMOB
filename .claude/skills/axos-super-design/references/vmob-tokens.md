# Tokens da VMob

Leia ao criar ou revisar qualquer tela da VMob. Os valores completos ficam em `assets/v-mob.proposta.tokens.json`; aqui está como usá-los.

## O que está aprovado e o que é proposta

| Status | Tokens |
|---|---|
| Aprovado (nov/2026) | `brand-white #FFFFFF`, `brand-orange #D9500A`, `action #FF751F` (segue a logo oficial) e `bg #2C2C54` (escolhido pelo fundador em 22/11/2026) |
| Herdado da base Axos | `text #E8EEF5`, fontes, raio de 5px, espaços de 4 a 32px, pesos 400/500/600 |
| **Proposta, sem aprovação** | Superfícies, bordas, `text-muted`, `on-brand`, estados do laranja, cores de status, escala de tipo, tamanhos de toque, tempos de movimento |

Por que a proposta existe: a camada da VMob só define as cores da marca e da ação. Sem ela, `surface` e `border` vêm da base Axos, pensada para outro azul, e `danger #E5484D` reprova no AA para texto sobre o marinho.

**Dois laranjas, de propósito.** `brand-orange #D9500A` é o laranja do "MOB" na logo. Sobre o marinho ele dá 4,07:1: serve para logo, ícone e áreas grandes, mas reprova como texto pequeno e como fundo de botão (nem branco nem marinho passam de 4,5:1 sobre ele). Por isso a ação no app usa `action #FF751F`, um laranja mais claro da mesma família.

## Onde cada cor pode ser usada

Contraste medido com `scripts/audit-contrast.mjs`.

| Token | Sobre `bg` | Sobre `surface` | Sobre `surface-raised` |
|---|---|---|---|
| `text` | Sim | Sim | Sim |
| `text-muted` | Sim | Sim | Sim |
| `action` como texto | Sim | Sim | **Não**: 4,39:1, só ícone ou texto grande |
| `brand-orange` (laranja da logo) | Só logo, ícone, área grande | Só logo, ícone, área grande | **Não** |
| `danger`, `success`, `warning`, `info` | Sim | Sim | Sim |

**Botão principal:** fundo `action`, texto `on-brand` (o marinho da logo, `#0A1B44`), 6,24:1. Texto branco sobre o laranja reprova no AA.

**Vermelho e laranja são próximos.** Como o laranja é a ação principal, erro nunca se comunica só pela cor. Junte sempre ícone e texto. A mesma regra vale para qualquer status, por causa de daltonismo.

## Camadas

```
bg              mapa e fundo da tela
surface         folha inferior, card, barra (mais escura que o fundo)
surface-raised  campo, chip, item selecionado dentro da folha
```

Não passe de três níveis. Se precisar de um quarto, a tela está com informação demais.

## Tipografia

Archivo. A escala parte da escala dos modelos do FigCraft, com o peso limitado a 600.

| Estilo | Tamanho/altura | Peso | Uso |
|---|---|---|---|
| `display` | 32/40 | 600 | Preço fechado, ganho da corrida, tempo restante |
| `title-l` | 24/32 | 600 | Título de tela |
| `title-m` | 20/28 | 600 | Título de seção ou folha |
| `title-s` | 17/24 | 600 | Título de item |
| `body-m` | 15/22 | 400 | Texto corrido |
| `body-s` | 13/18 | 400 | Apoio |
| `label-m` | 14/20 | 500 | Botão, rótulo, aba |
| `label-s` | 12/16 | 500 | Metadado; menor tamanho permitido |

Valores em dinheiro, distância e tempo usam numerais tabulares (`font-variant-numeric: tabular-nums`). Assim um contador não faz o texto em volta tremer.

Para quem dirige, use no mínimo `title-s` em informação lida com o carro em movimento.

## Espaço e movimento

- Espaços: 4, 8, 12, 16, 24, 32 (base) e 40, 48 (proposta). Margem lateral de tela: 16px.
- Movimento: 120ms para toque, 200ms para folhas, 320ms para mudança de etapa. Sem animação decorativa, e respeite a preferência de reduzir movimento do sistema.

## Mapa

Use estilo escuro do Mapbox, conforme o PRD, com os tons puxados para o azul-marinho. A rota em `action` é o único elemento forte do mapa. O mapa de calor do motorista usa `warning` e `action` com transparência, e deve deixar nomes de ruas legíveis.

## Para aprovar a proposta

1. Mova os valores aprovados para `axos-design/tokens/products/v-mob.tokens.json`.
2. Remova o item de `_pendente`.
3. Rode `node scripts/build-tokens.mjs` e a auditoria de contraste.
4. Registre em `docs/melhorias/registro.md`.
