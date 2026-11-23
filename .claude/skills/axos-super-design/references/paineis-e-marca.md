# Painéis, marca, ícones e arquivos

Leia para painel administrativo, marketing, material impresso, ícones, logos ou ao organizar arquivos de arte.

## Produtos e camadas

| Produto | Camada visual |
|---|---|
| `v-mob` | Camada própria: `tokens/products/v-mob.tokens.json` |
| `v-mob-pay` | Base Axos, até ter camada própria |

Produto novo que precise de paleta própria ganha `tokens/products/<produto>.tokens.json` com **só o que difere da base**. Em web, a camada entra com `data-product="<produto>"`.

## Painéis e SaaS

Quem usa painel trabalha horas nele. Priorize leitura, densidade e rapidez.

- Inter (desde 23/11/2026), raio de 5px, bons espaçamentos e poucas cores, como no app.
- Tabelas: números alinhados à direita com numerais tabulares, cabeçalho fixo, filtros persistentes.
- Indicadores: o número principal vem com período e comparação. Um número sozinho não informa nada.
- Toda ação sensível de homologação, tarifa, bloqueio ou fundo pede confirmação e registra quem fez.
- Dados pessoais seguem a LGPD: mostre só o necessário ao papel de quem acessa e mascare o que couber.

Para o painel da VMob, os indicadores do PRD (capítulo 13.2) são o ponto de partida: corridas por motorista por dia, nota média, tempo de chegada, cancelamentos, online contra cadastrados, acionamentos de jornada, parceiros formalizados, arrecadação do fundo por categoria, incidentes e líquido contra custos fixos.

## Marca e marketing

- Display em Cormorant Garamond, apoio em Montserrat.
- Azul marinho `#0A2540` com acentos dourados.
- O dourado `#C9A24B` ainda está para confirmar em `tokens/axos.tokens.json`. Sinalize se ele for usado em peça final.
- Não use a camada de marketing dentro de telas de produto.
- Antes de embutir fonte em PDF distribuído, confirme a licença.

**Logo oficial da VMob (definida em 12/11/2026):** `axos-design/brand/logos/vmob-logo-oficial.jpg`. Silhueta de carro hatch em traço branco envolvendo o wordmark: "V" em branco e "MOB" em laranja, ambos em sans-serif bold geométrica, sobre azul-marinho. Abaixo, a linha "Vale Mobilidade Urbana" em branco, entre um traço branco à esquerda e um traço laranja à direita. Use esse arquivo como está; não redesenhe, não recolora e não troque a fonte do logo.

Desde 12/11/2026 os tokens da VMob seguem a logo: marinho `#0A1B44` (fundo da imagem; desde 22/11/2026 o fundo do app é `#091C40`), `brand-white #FFFFFF` (V) e `brand-orange #D9500A` (MOB), amostrados do JPEG. A ação no app usa `action #FF751F`, porque o laranja da logo reprova no AA para texto e botão (veja `vmob-tokens.md`). A paleta antiga (V `#DADADA`, fundo verde-petróleo `#032834`) foi aposentada. Falta uma versão vetorial (SVG) e uma versão sobre fundo claro; peça ao dono da marca antes de produzir peça final que precise delas.

O slogan de campanha continua "O Vale em movimento!". "Vale Mobilidade Urbana" é o descritor que faz parte do logo.

## Ícones

Especificação do conjunto Axos:

- Grade de 24x24, área útil de 20x20.
- Traço uniforme de 1,75px, pontas arredondadas.
- Cor via `currentColor`; a cor vem do tema e nunca fica fixa no SVG.
- Sem preenchimento decorativo, gradiente ou sombra.
- Reconhecível em 20px e nítido em 2x.
- Nome: `icon-<nome>.svg`; versão grande: `icon-<nome>@2x.svg`.
- SVG sem script, `onload` ou `javascript:`.

Revise em 20px, em 32px e lado a lado no catálogo. Um ícone que só funciona grande não funciona.

## Organização de arquivos

```
axos-design/
  tokens/                 fonte da verdade visual
  brand/                  logos e ícones
  products/<produto>/src      arquivos-fonte
  products/<produto>/exports  saídas geradas; nunca edite à mão
  templates/              modelos reutilizáveis
  docs/melhorias/registro.md  aprendizados e mudanças de padrão
```

- Nomes em kebab-case: `tela-confirmacao-corrida.png`.
- Arquivo acima de 5 MB falha na verificação, exceto PSD/PSB.
- Binários pesados vão por Git LFS.
- Rode `node scripts/check-assets.mjs` antes de entregar artes.
- Exporte SVG para vetor e PNG @2x quando aplicável.

## Revisão mensal de qualidade

Do `docs/melhoria-continua.md`: em 30 minutos por mês, leia o registro, escolha de 1 a 3 melhorias para virar padrão (token, modelo ou checagem) e atualize o CHANGELOG. Indicadores: retrabalho, falhas de verificação, reuso de modelos e tempo de entrega por arte.
