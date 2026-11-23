# UX de mobilidade para a VMob

Leia ao desenhar telas de VMob, VMob Driver, VMob Express Parceiro ou Corporation. Tudo que está aqui vem do PRD, salvo o que está marcado como recomendação. Quando houver dúvida sobre uma regra, confira `docs/prd.md`.

## Sumário

- Quem usa e em que situação
- App VMob (passageiro)
- App VMob Driver
- VMob Express Parceiro
- VMob Corporation
- Dinheiro e VMob-Pay
- Valores de referência
- Pontos em aberto no PRD

## Quem usa e em que situação

| Pessoa | Situação real | O que isso exige |
|---|---|---|
| Passageiro | Na rua, às vezes à noite, com pressa | Pedir em poucos toques; ver preço e segurança sem procurar |
| Motorista | Ao volante, com sol ou à noite | Leitura em um olhar, alvos de 56px, nada cobrindo a navegação |
| Motociclista | De capacete e luvas, parado para operar | Alvos grandes, poucos passos, câmera e QR Code rápidos |
| Equipe Axos | Mesa, muitos dados | Densidade, filtros, trilha de auditoria (ver `paineis-e-marca.md`) |

**Segurança acima de tudo para quem dirige.** Com o veículo em movimento, mostre só o essencial. Nada de formulário, texto longo ou modal sobre a navegação. Alertas que exigem leitura esperam a parada. Recomendação: testar a legibilidade sob sol forte, porque o centro do app do motorista é grafite.

## App VMob (passageiro)

Fluxo principal:

| Etapa | O que a tela precisa ter |
|---|---|
| Início | Mapa e campo "Para onde?"; endereços recentes |
| Escolha | Modais disponíveis, com **preço fechado** antes de confirmar |
| Confirmação | Origem, destino, preço, composição do preço (km e minutos) acessível, forma de pagamento, botão único "Confirmar corrida" |
| Buscando | Estado claro, com opção de cancelar |
| A caminho | Motorista, veículo, placa, nota, tempo de chegada |
| Em corrida | Rota, destino, tempo restante, acesso a segurança e suporte humano |
| Fim | Avaliação e opção de bloquear |

Regras que afetam a interface:

- **Preço fechado:** o valor é mostrado e aceito antes de a corrida começar.
- **Alta demanda:** quando o km subir de R$ 1,60 para R$ 1,75 por demanda, mostre o aviso claro antes da confirmação. Nunca depois.
- **Paradas:** no máximo 2 intermediárias, além do destino final.
- **Mudança durante a viagem:** alterar paradas ou destino recalcula a tarifa, e o novo valor aparece para o passageiro **antes** de valer.
- **Espera em paradas intermediárias:** 0 a 5 min grátis, com contador visível para os dois lados. Do 6º ao 9º minuto, R$ 0,35 por minuto, com aviso e valor atualizado. Em 10 min ou mais, o motorista pode encerrar no local. O capítulo 7 do PRD trata só de paradas: não aplique essa regra à espera no embarque, que é no-show e está em aberto.
- **Avaliação:** de 1 a 5 estrelas. Em 4 e 5, tags positivas opcionais. De 1 a 3, o motivo é obrigatório.
- **Bloquear motorista:** disponível no fim da corrida, na avaliação e no histórico. É silencioso: o motorista não recebe aviso, então a confirmação deve tranquilizar o passageiro sobre isso.

## App VMob Driver

| Tela | O que a tela precisa ter |
|---|---|
| Início | Botão Ficar Online, tempo de jornada, ganhos do dia, mapa de calor |
| Nova corrida | Ganho, distância até o embarque, destino, tempo para aceitar; lida em um olhar |
| Navegação | Mapa em tela cheia, próxima manobra, ação de etapa |
| Espera | Contador da franquia, valor acumulado, botão de encerramento parcial só depois de 10 min |
| Carteira | Saldo, repasses, saque e divisão 75/20/5 transparente |
| Guincho | Botão único "Socorro Mecânico", sempre acessível durante a jornada |

**Jornada de trabalho.** Esta é a regra mais sensível do app, porque bloqueia a renda da pessoa. Explique o porquê em tom de cuidado, sempre com o tempo restante.

| Marco | Interface |
|---|---|
| 10 h online | Push informativo com o tempo restante |
| 11h30 | Alerta de prioridade alta: concluir a última corrida |
| 12 h | Offline automático, sem novos aceites |
| Descanso | Contagem das 11 h contínuas; o botão Ficar Online volta só no fim |
| 5º dia seguido | Alerta visual para programar a folga |
| 6 dias seguidos | Botão Online travado por 24 h, com contagem |

O tempo vem sempre do servidor. A interface mostra o que o servidor informa e nunca calcula isso pelo relógio do celular. Sem conexão, mostre o último tempo recebido, sem contagem local.

Com o carro em movimento, o alerta é uma faixa que não pede toque, com frase curta e sem cobrir a próxima manobra. A explicação completa só aparece com o carro parado. Entre 11h30 e 12 h, "última corrida" é orientação: os aceites só param às 12 h.

**Formalização fiscal.** A partir do 6º mês, lembretes da Solara com guia para abrir o MEI. No dia 365 sem CNPJ válido, saques e novas corridas ficam bloqueados. O saldo continua sendo do parceiro: deixe isso explícito na tela de bloqueio, junto do caminho para regularizar.

**Governança.** Nota abaixo de 4,6 gera alerta preventivo e orientação da Solara. O tom é de apoio, não de punição.

## VMob Express Parceiro

Pedido de entrega, com a evidência de cada etapa:

| Etapa | Evidência |
|---|---|
| Criado | Origem, destino, tipo de item, valor declarado |
| Aceito | Identificação do parceiro |
| Coletado | QR Code do pedido ou foto do pacote lacrado |
| Em trânsito | Telemetria em tempo real |
| Entregue | PIN do destinatário ou assinatura digital |
| Concluído | Prova de entrega registrada; repasse liberado |

Sem prova de entrega válida, o pedido não conclui. Mostre o que falta e o que fazer. A tela de câmera precisa funcionar com pouca luz e abrir direto na etapa.

Itens proibidos (inflamáveis, substâncias ilícitas, armas, dinheiro sem escolta) devem aparecer na criação do pedido, antes de ele existir.

## VMob Corporation

Só para empresas com CNPJ cadastrado. O tom sobe um degrau de sobriedade, mas continua no sistema VMob.

- Reserva de ida e volta em uma interface só.
- Número do voo acompanhado, com horário de embarque reajustado.
- Fatura mensal consolidada por CNPJ, com data, trecho, funcionário, valor e centro de custo opcional.
- Empresa autoriza quais funcionários podem solicitar corridas.

## Dinheiro e VMob-Pay

O VMob-Pay é um sistema separado, com repositório e banco próprios. A interface do VMob **mostra** saldo, repasse e pagamento; quem guarda e calcula é o Pay.

A divisão oficial é 75% motorista, 20% plataforma e 5% fundo. A divisão 82/18 que aparece nos documentos do Pay foi anulada pelo fundador; não a use. Em corrida paga em dinheiro, o débito no saldo do motorista é de 25%.

- Telas financeiras mostram sempre o estado real: processando, concluído, recusado. Nunca presuma sucesso.
- Depois de um erro de pagamento, deixe claro se houve cobrança.
- Se o saldo não puder ser consultado, diga isso. Não mostre R$ 0,00 no lugar de "indisponível".

## Valores de referência

Use nos mockups para a tela parecer real e correta.

| Item | Valor |
|---|---|
| Carro, km | R$ 1,60 fraco; R$ 1,75 pico (6h às 9h, 17h às 20h); R$ 1,85 madrugada (0h às 5h) |
| Carro, minuto | R$ 0,35; R$ 0,85 com chuva |
| Moto, km | Passageiro igual ao carro; entrega R$ 1,60 fixo |
| Moto, minuto | R$ 0,30; R$ 0,50 com chuva |
| Fórmula | km x valor do km + minutos x valor do minuto + espera excedente |
| Exemplo | 6 km em 12 min de carro, horário fraco: R$ 13,80 (motorista R$ 10,35) |
| Divisão | 75% motorista, 20% plataforma, 5% Fundo de Segurança e Proteção |
| Cidades | Piloto em Taubaté; área completa: Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá. O Litoral Norte saiu da área |

## Pontos em aberto no PRD

Não invente valor para estes itens. Sinalize na entrega:

- Tarifa mínima, cancelamento, no-show e seguro por corrida.
- Se a faixa de horário vale pela solicitação ou pelo embarque.
- Se o passageiro de moto aparece na mesma tela do carro.
- Tarifa da Corporation.
- Reembolso de trecho não realizado no encerramento parcial.
- Conflito na jornada: com janela móvel de 24 h, 11 h de descanso ainda não liberam 12 h novas (falta 1 h). A tela de descanso depende dessa decisão.
- O que acontece quando as 12 h estouram no meio da corrida. Terminar a corrida é só sugestão do PRD; a tela não deve prometer isso.
- Se o alerta de 11h30 respeita o modo silencioso do telefone, e o tempo limite para considerar o motorista desconectado.
- Quando liberar o botão "Concluir corrida". Recomendação: só perto do destino, para evitar toque acidental em movimento.
- Se a forma de pagamento final será PIX, cartão ou ambas: o Pix nos mockups é exemplo.
