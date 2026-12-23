# Tokens da VMob

Leia ao criar ou revisar qualquer tela da VMob. Os valores aprovados ficam em `axos-design/tokens/products/v-mob.tokens.json`; o que ainda é proposta, em `assets/v-mob.proposta.tokens.json`. Aqui está como usá-los. No app, as cores de cada zona vêm de `usePaleta()` (`packages/tema/src/zona.tsx`), nunca de um hex fixo.

## O que está aprovado e o que é proposta

| Status | Tokens |
|---|---|
| Aprovado pelo fundador (nov e dez/2026) | `brand-white #FFFFFF`, `brand-orange #D9500A` (logo antiga, aposentada), `bg #051642` (cabeçalho), zona escura `canvas #1C2026` e família grafite, zona clara `claro-*` (gelo `#E5EBF1`), `action #04D26E` com `on-brand #051642`, `action-text`, raios `bloco 6px`, `item 3px`, `pilula`, fonte Inter |
| Herdado da base Axos | `text #E8EEF5`, espaços de 4 a 32px, pesos 400/500/600 |
| **Proposta, sem aprovação** | Cores de status da zona escura (`danger`, `success`, `warning`, `info`), escala de tipo, tamanhos de toque, tempos de movimento |

## Layout por zonas (23/11/2026)

| Zona | Onde | Fundo | Texto |
|---|---|---|---|
| Marca | Cabeçalho dos dois apps: logo à esquerda, menu hambúrguer branco à direita | `bg #051642` | `brand-white`, `text` |
| Clara | Centro do VMob (passageiro) | `claro-canvas #E5EBF1`; cards `claro-surface #FFFFFF` | `claro-text #0A1B44` (marinho) |
| Escura | Centro do VMob Driver | `canvas #1C2026`; cards `surface #2A3038` | `text #E8EEF5` |

Não existe alternador de tema: cada zona tem paleta fixa. O rodapé não tem faixa própria; o botão fica no fundo da área central, 10px acima da borda de baixo. Os dois apps ficam bem distintos à primeira vista, e a marca segura a identidade no cabeçalho.

## Verdes de ação (22/12/2026)

O verde representa o Vale do Paraíba (fundador).

- **Botão:** fundo `action #04D26E` (verde da logo), texto `on-brand #051642` (azul da logo). Texto branco reprova (2:1).
- **Verde como texto, link, contorno, caixa marcada ou rota:** `action-text #04D26E` na zona escura e `claro-action-text #00703C` na clara.
- **Links da tela de entrar:** sublinhados; com o mouse ou o toque, acendem com fundo `action` e texto `on-brand`.
- **Foco:** contorno verde (`#00703C` no claro, `#04D26E` no escuro), definido no `public/index.html` de cada app; sem isso o navegador usa laranja.
- **Painel operacional:** mesmos verdes; em fundo branco, detalhes e barras usam `claro-action-text`.

Verde de ação e verde de sucesso são próximos: estado nunca se comunica só pela cor. Junte sempre texto, e ícone quando houver.

## Botão

Pílula (`radius-pilula`), 47px de altura visível nos dois apps, rótulo `label-m` 16px em 600. A área de toque é maior que o desenho: 44px no padrão e 56px no motorista, por `hitSlop`. No rodapé, 75% da largura no celular e até 270px no tablet e no computador. Um só botão verde por tela. Com o mouse em cima ou o dedo tocando, cresce 6%; com as animações do aparelho desligadas, cresce sem transição.

## Camadas

```
canvas          fundo da área central da zona
surface         folha, card, lista, aviso (raio de bloco, 6px)
surface-raised  campo, chip, item selecionado, botão secundário (raio de item, 3px)
```

Não passe de três níveis. Se precisar de um quarto, a tela está com informação demais.

## Tipografia

Inter em todo o sistema (desde 23/11/2026; antes Archivo), embutida nos apps. Tamanhos +2px e pesos um nível acima da escala original, a pedido do fundador. O teto de peso é 600.

| Estilo | Tamanho/altura | Peso | Uso |
|---|---|---|---|
| `display` | 34/42 | 600 | Valor da corrida, ganho da corrida, tempo restante |
| `title-l` | 26/34 | 600 | Título de tela |
| `title-m` | 22/30 | 600 | Título de seção ou folha |
| `title-s` | 19/26 | 600 | Título de item |
| `body-m` | 17/24 | 500 | Texto corrido |
| `body-s` | 15/20 | 500 | Apoio |
| `label-m` | 16/22 | 600 | Botão, rótulo, aba |
| `label-s` | 14/18 | 600 | Metadado; menor tamanho permitido |

Valores em dinheiro, distância e tempo usam numerais tabulares (`tabular`/`tabular-nums`). Assim um contador não faz o texto em volta tremer.

Para quem dirige, use no mínimo `title-s` em informação lida com o carro em movimento.

## Espaço e movimento

- Espaços: 4, 8, 12, 16, 24, 32 (base) e 40, 48 (proposta). Margem lateral de tela: 16px no celular, 24px no tablet e 32px no computador, com o conteúdo limitado a 1140px.
- Movimento: 120ms para toque, 200ms para folhas, 320ms para mudança de etapa. Sem animação decorativa, e respeite a preferência de reduzir movimento do sistema.

## Mapa

O passageiro usa o estilo claro do Mapbox (`light-v11`), para casar com o centro gelo. Quando o app do motorista ganhar mapa, ele fica no estilo escuro, como o grafite. Um estilo próprio no Mapbox Studio, com as cores da marca, ainda não foi criado. A rota em `action` é o único elemento forte do mapa. O mapa de calor do motorista usa `warning` e `action` com transparência, e deve deixar nomes de ruas legíveis.

## Para aprovar a proposta

1. Mova os valores aprovados para `axos-design/tokens/products/v-mob.tokens.json`.
2. Remova o item de `_pendente`.
3. Rode `node scripts/build-tokens.mjs`, `npm run tokens` e a auditoria de contraste.
4. Registre em `docs/melhorias/registro.md`.
