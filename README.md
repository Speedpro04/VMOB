# VMOB

Repositorio do produto **VMob** (antigo Vale Car) — plataforma regional de mobilidade e logística da **Axos Hub / Atlas Corporation** para o Vale do Paraíba: Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá. O Litoral Norte, citado no PRD v3.0, saiu da área em novembro de 2026.

## O que tem aqui

| Caminho | Conteúdo |
|---------|----------|
| `docs/prd.md` | PRD v3.1 — Documento Mestre de Requisitos de Produto (estratégia, finanças, operação, compliance e arquitetura). Edição: novembro de 2026. |
| `VMob [atualizado].pdf` | PRD v3.0 em PDF, mantido como histórico. Edição: outubro de 2026. |
| `docs/vmob-volta.md` | Proposta da funcionalidade que procura a corrida de volta do motorista entre cidades. |
| `axos-design/` | Sistema de design da Axos extraído do `axos-design.zip`. Contém tokens, CSS, marca, produtos e templates, incluindo `products/v-mob/` com os ativos visuais da VMob (cinza claro `#DADADA`, laranja `#FF751F`, fundo verde-petróleo `#032834`). |

## Como usar

- `docs/prd.md` é a referência de produto (PRD). Use-o para validar escopo, tarifas, jornada do motorista, fundo de 5% e arquitetura técnica antes de implementar. O PDF na raiz é só o histórico da v3.0.
- A pasta `axos-design/` é a identidade visual como dados. Siga `axos-design/tokens/axos.tokens.json` (base) e `axos-design/tokens/products/v-mob.tokens.json` (sobrescrita da VMob). O CSS gerado fica em `axos-design/tokens/dist/v-mob.css` e se aplica com `data-product="v-mob"`.

## Detalhes da marca (VMob)

```css
[data-product="v-mob"] {
  --axos-color-brand-gray: #DADADA;       /* V do wordmark */
  --axos-color-brand-orange: #FF751F;     /* Mob do wordmark / ação principal */
  --axos-color-bg: #032834;               /* fundo verde-petróleo escuro */
}
```

Mais detalhes: `axos-design/README.md`, `axos-design/CLAUDE.md` e `axos-design/docs/qualidade-checklist.md`.
