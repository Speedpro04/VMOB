# VMOB

Repositorio do produto **VMob** (antigo Vale Car) — plataforma regional de mobilidade e logística da **Axos Hub / Atlas Corporation** para o Vale do Paraíba: Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá. O Litoral Norte, citado no PRD v3.0, saiu da área em novembro de 2026.

## O que tem aqui

| Caminho | Conteúdo |
|---------|----------|
| `AGENTS.md` | Regras para agentes de IA neste repositório: escopo, Supabase, migrations, design e segredos. O `CLAUDE.md` só aponta para ele. |
| `docs/prd.md` | PRD v3.1 — Documento Mestre de Requisitos de Produto (estratégia, finanças, operação, compliance e arquitetura). Edição: novembro de 2026. |
| `VMob [atualizado].pdf` | PRD v3.0 em PDF, mantido como histórico. Edição: outubro de 2026. |
| `apps/vmob/` | App **VMob** do passageiro (Expo SDK 58, React Native, Expo Router). |
| `apps/vmob-driver/` | App **VMob Driver** do motorista, com alvos de toque de 56px. |
| `packages/tema/` | Tokens da VMob (gerados do `axos-design` por `npm run tokens`), fonte Inter e componentes base: `Texto`, `Botao`, `Campo`, `Aviso`, `Tela`, `Logo`, `ListaCidades`. |
| `packages/supabase/` | Cliente Supabase dos apps (recusa outro projeto e a chave secreta), sessão, cidades e telefone. |
| `packages/mapa/` | Mapa da Mapbox em estilo escuro (nativo e web) e busca de endereços restrita às sete cidades. |
| `packages/acesso/` | Entrada por e-mail com código (sem senha), comum aos dois apps. |
| `supabase/` | Backend de dados da VMob: migrations versionadas (trilha de auditoria encadeada por hash, domínio com RLS e regras no banco) e testes em `supabase/tests/`. |
| `docs/backend/controles-iso.md` | Como o backend atende a auditoria e o mapa de controles da ISO/IEC 27001, com o que falta para certificar. |
| `docs/vmob-volta.md` | Proposta da funcionalidade que procura a corrida de volta do motorista entre cidades. |
| `axos-design/` | Sistema de design da Axos extraído do `axos-design.zip`. Contém tokens, CSS, marca, produtos e templates, incluindo `products/v-mob/` com os ativos visuais da VMob (V branco `#FFFFFF`, verde da logo e dos botões `#04D26E`, azul da logo e do cabeçalho `#051642`). A logo oficial fica em `axos-design/brand/logos/` (`vmob-passageiro.svg` e `vmob-motorista.svg`). |

## Rodar os apps

Requisito: Node 20 ou mais novo. Em cada app, copie `.env.example` para `.env.local` e preencha a URL e a chave **publishable** do projeto `perrnmuiqrgcsomsebzx`.

```bash
npm install            # na raiz: instala tudo e liga os pacotes
npm run vmob           # app do passageiro (Expo); tecle w para abrir no navegador
npm run driver         # app do motorista
npm run typecheck      # TypeScript em todos os pacotes
npm run tokens         # regera packages/tema/src/tokens.ts a partir do axos-design
```

Para ver os dois apps sempre em formato celular (375x812), com os servidores web nas portas 8081 e 8082 rodando:

```bash
node tools/celular/servidor.mjs   # abre em http://localhost:8090
```

A mesma página vai publicada em https://vmob.online/teste.html, apontando para os sites (vmob.online e motorista.vmob.online). Ela põe cada app numa moldura de celular, com botões para o passageiro, o motorista ou os dois lado a lado. Funciona no Chrome e no navegador do Claude. O app continua responsivo nos três modos; só a pré-visualização fica fixa no celular.

O mapa e a busca de endereços usam a Mapbox. Coloque o token **público** (`pk.`) em `EXPO_PUBLIC_MAPBOX_TOKEN`, no `.env.local` do app. Sem ele, o app mostra o aviso "Mapa indisponível". No navegador o mapa usa o Mapbox GL JS. No celular, o SDK nativo não roda no Expo Go: é preciso um build de desenvolvimento (`npx expo run:android` com o Android Studio instalado, ou um build pelo EAS).

## Como usar

- `docs/prd.md` é a referência de produto (PRD). Use-o para validar escopo, tarifas, jornada do motorista, fundo de 5% e arquitetura técnica antes de implementar. O PDF na raiz é só o histórico da v3.0.
- A pasta `axos-design/` é a identidade visual como dados. Siga `axos-design/tokens/axos.tokens.json` (base) e `axos-design/tokens/products/v-mob.tokens.json` (sobrescrita da VMob). O CSS gerado fica em `axos-design/tokens/dist/v-mob.css` e se aplica com `data-product="v-mob"`.

## Detalhes da marca (VMob)

```css
[data-product="v-mob"] {
  --axos-color-brand-white: #FFFFFF;      /* V do wordmark */
  --axos-color-on-brand: #051642;         /* texto sobre o verde */
  --axos-color-action: #04D26E;           /* ação principal, o verde do Vale */
  --axos-color-bg: #051642;               /* azul da logo (22/12/2026) */
}
```

Mais detalhes: `axos-design/README.md`, `axos-design/CLAUDE.md` e `axos-design/docs/qualidade-checklist.md`.
