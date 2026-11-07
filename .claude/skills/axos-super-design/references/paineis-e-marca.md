# Painéis, marca, ícones e arquivos

Leia para painel administrativo, marketing, material impresso, ícones, logos ou ao organizar arquivos de arte.

## Produtos e camadas

| Produto | Camada visual |
|---|---|
| `v-mob` | Camada própria: `tokens/products/v-mob.tokens.json` |
| `axos-relatorios` | Camada própria, com grafite, verde e vermelho ainda pendentes |
| `central-atendimento`, `solara-connect`, `solara-estetica`, `solara-render`, `yachts-atlas` | Base Axos, até terem camada própria |

Produto novo que precise de paleta própria ganha `tokens/products/<produto>.tokens.json` com **só o que difere da base**. Em web, a camada entra com `data-product="<produto>"`.

## Painéis e SaaS

Quem usa painel trabalha horas nele. Priorize leitura, densidade e rapidez.

- Archivo, raio de 5px, dark mode, bons espaçamentos e poucas cores, como no app.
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

Na marca VMob, o wordmark tem o V em cinza claro `#DADADA` e o Mob em laranja `#FF751F`, sobre o verde-petróleo `#032834`. A pasta `brand/logos` ainda está vazia; não redesenhe o logo por conta própria. Use texto como substituto provisório e diga isso na entrega. O slogan é "O Vale em movimento!".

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
