# Registro de melhorias

| Data | Produto | Problema ou oportunidade | Causa | Acao | Virou padrao? | Status |
|---|---|---|---|---|---|---|
| 2026-10-31 | todos | Criacao do repositorio | n/a | Estrutura base, tokens, CI | sim | feito |
| 2026-10-31 | v-mob | Paletas proprias nao cabem na base navy/dourado | Tokens so da Axos | Camada por produto sobre a base | sim | feito |
| 2026-11-12 | v-mob | Logo oficial definida | Pasta brand/logos vazia | Adicionada `brand/logos/vmob-logo-oficial.jpg`; cores do logo (marinho ~#0A1B45, laranja ~#D9540A) divergem dos tokens de out/2026 | sim | falta SVG |
| 2026-11-12 | v-mob | Tokens seguem a logo oficial | Paleta verde-petroleo divergia da logo | `bg #0A1B44`, `brand-white`, `brand-orange #D9500A`; novo `action #FF751F` porque o laranja da logo reprova no AA; proposta de superficies refeita para o marinho, auditoria 32/32 | sim | feito |
| 2026-11-22 | v-mob | Fundo do app trocado para `#2C2C54` | Decisao do fundador | `bg #2C2C54`; proposta de superficies refeita: `surface #1C1C39` (mais escura que o fundo, porque uma folha mais clara derrubaria o laranja de acao abaixo de 4,5:1), `surface-raised #33335F`, `border #4A4A7E`; logo JPEG vira placa com raio de 5px; auditoria 32/32 sem avisos | sim | substituido |
| 2026-11-22 | v-mob | Fundo do app volta ao marinho: `#091C40` | Decisao do fundador depois de ver o `#2C2C54` | `bg #091C40`; superficies voltam a proposta do marinho (`surface #172E66`, `surface-raised #22407F`, `border #35528F`); auditoria 32/32 sem avisos | sim | feito |
| 2026-11-22 | v-mob | Logo destoava do fundo do app | JPEG com fundo marinho embutido e ruido de compressao | Nova `brand/logos/vmob-logo-oficial-transparente.png`: fundo removido por separacao de cor (branco e laranja sobre o marinho medido `#091B46`), traco e cores do original. O app e a tela de abertura usam o PNG | sim | feito (falta SVG) |
