# VMob Volta

Funcionalidade para reduzir ao mínimo a volta vazia do motorista em corridas entre cidades.

**Status:** proposta, ainda sem aprovação. Nada aqui foi programado. Valores e tempos são parâmetros iniciais, para calibrar com dados reais.

## Objetivo

Quando uma corrida termina fora da cidade-base do motorista, o app procura a volta antes da chegada. Ele tenta primeiro uma corrida direta até a base. Se não houver, monta a volta em trechos pelo corredor. Se ainda assim não houver passageiro, o motorista não fica no prejuízo.

Nenhum sistema consegue garantir passageiro em toda volta. Por isso, a promessa ao motorista é esta: **o app procura sua volta antes de você chegar, e a viagem de ida já cobre o retorno se ela não aparecer.** O app não deve anunciar "volta garantida".

## Por que funciona nesta região

As sete cidades ficam em linha pela Via Dutra:

```text
Jacareí - São José dos Campos - Caçapava - Taubaté - Pindamonhangaba - Aparecida - Guaratinguetá
```

Em um corredor assim, a volta não precisa ser uma corrida só. Um motorista de Taubaté que termina em Guaratinguetá pode voltar com uma corrida até Aparecida e outra até Pindamonhangaba. Cada trecho paga e o aproxima de casa.

## Como funciona

### 1. Ao aceitar a corrida

A tela de oferta mostra o destino, o valor e a chance de volta daquele trecho: alta, média ou baixa, calculada pelo histórico. A chance nunca aparece como certeza.

### 2. Antes de chegar

A busca começa 15 minutos antes do fim da corrida, porque o destino e o horário já são conhecidos. O motor tenta, nesta ordem:

| Ordem | Fonte | Exemplo |
|---|---|---|
| 1 | Reserva já agendada para a direção da base | Passageiro que marcou Guaratinguetá a Taubaté às 18h |
| 2 | Pedido aberto perto do ponto de chegada | Passageiro chamando agora, indo para Taubaté |
| 3 | Corrida em trecho que aproxima da base | Aparecida a Pindamonhangaba |

Com o carro em movimento, a oferta segue as regras de direção do app: pouca informação e nenhum formulário. A resposta só é pedida depois de encerrar a corrida atual.

### 3. Ao chegar

Se a volta já foi encontrada, o motorista vê a oferta ao encerrar a corrida. Se não, ele escolhe:

- **Esperar aqui:** até 15 minutos, com indicação de um ponto próximo com mais chance de chamada.
- **Voltar agora:** liga o modo Voltando, que continua procurando pelo caminho.

### 4. Modo Voltando

O motorista só recebe corridas que o aproximam da base. Uma corrida entra quando:

- reduz a distância até a base em pelo menos metade dos km rodados;
- o desvio até o embarque é de até 2 km;
- cabe no tempo de jornada que resta.

O modo termina ao chegar à base ou quando o motorista desliga.

### 5. Se não aparecer ninguém

A ida já cobre o retorno com um **adicional intermunicipal** dentro do preço fechado, como o PRD sugere. O passageiro vê o valor antes de confirmar, sem cobrança surpresa depois.

O adicional não sai do Fundo de Segurança e Proteção, que já tem usos definidos.

## Como aumentar as voltas ocupadas

A volta só existe se houver demanda no sentido contrário. Três alavancas ajudam:

- **Reserva entre cidades:** o passageiro agenda a viagem, o que dá ao motor horas de antecedência.
- **Viagem de volta sugerida:** quem foi de Taubaté a São José dos Campos recebe a opção de já marcar o retorno.
- **Tarifa de retorno:** um valor menor para o passageiro que aceita o carro que está voltando. É a alavanca mais forte, mas precisa fechar a conta do motorista. Depende da decisão 3.

A VMob Corporation pode usar o mesmo motor. O "casamento de retorno" do PRD (item 11.3) é o mesmo problema.

## Regras que continuam valendo

| Regra | Efeito no VMob Volta |
|---|---|
| Jornada de 12 h | Corrida entre cidades não é oferecida se não couber no tempo restante. Com pouco tempo, a oferta avisa que a volta pode não caber na jornada |
| Bloqueio entre motorista e passageiro | Nunca são pareados, nem na volta |
| Preço fechado | A corrida de volta usa os parâmetros da cidade de partida dela |
| Dinheiro pausado no VMob Pay | Corridas em dinheiro não entram nas ofertas de volta |
| Divisão 75/20/5 | Vale para a corrida de volta como para qualquer corrida |

## Equilíbrio com os motoristas locais

Sem limite, quem está voltando tiraria corridas de quem trabalha naquela cidade. Por isso:

- A prioridade do motorista que volta vale só para corridas no sentido da base dele.
- Corridas urbanas da cidade ficam com os motoristas locais. O motorista de fora só recebe se não houver local disponível perto.
- O motorista não pode usar a volta para trabalhar em outra cidade. A prioridade acaba ao chegar à base ou depois de 2 horas.

## Exemplo

Corrida de Taubaté a São José dos Campos, com distância aproximada de 45 km, supondo 45 minutos, horário fraco e sem chuva:

| Item | Valor |
|---|---|
| 45 km x R$ 1,60 | R$ 72,00 |
| 45 min x R$ 0,35 | R$ 15,75 |
| Preço da ida, sem adicional | R$ 87,75 |
| Motorista (75%) | R$ 65,81 |
| Plataforma (20%) | R$ 17,55 |
| Fundo (5%) | R$ 4,39 |

Sem volta ocupada, esses R$ 65,81 pagam 90 km rodados. Com uma corrida de volta igual, o motorista recebe o dobro pelos mesmos 90 km.

## O que o sistema precisa guardar

| Dado | Uso |
|---|---|
| Cidade-base do motorista | Define o sentido da volta |
| Sessão de volta | Início, fim, modo, corridas e km vazios |
| Pares de cidades liberados | Liga e desliga a função conforme o jurídico |
| Parâmetros por par de cidades | Tempo de espera, desvio, adicional e prioridade |
| Reservas entre cidades | Demanda conhecida com antecedência |
| Histórico por trecho e horário | Calcula a chance de volta |

## Indicadores

- **Taxa de volta ocupada:** corridas entre cidades com volta paga, sobre o total.
- **Km vazios por corrida entre cidades.**
- **Tempo de espera até a volta.**
- **Ganho por km rodado** em viagens entre cidades.
- **Reclamações de motoristas locais.**

## Lançamento

| Fase | O que entra |
|---|---|
| Piloto em Taubaté | Só medição: registrar corridas que saem da cidade e os km vazios |
| Expansão | Primeiro par liberado pelo jurídico, com o modo Voltando |
| Depois | Reservas, viagem de volta sugerida e tarifa de retorno |

O piloto do PRD roda em uma cidade só, então a função só faz sentido a partir da expansão. Os dados do piloto mostram quais pares de cidades justificam começar.

## Decisões pendentes

1. **Jurídico (bloqueia a função):** cada prefeitura precisa permitir que um motorista de outra cidade embarque passageiros ali. Sem isso, a volta só pode acontecer em pares liberados.
2. **PRD:** o item 1.4 deixa o despacho entre cidades fora do escopo, e esta função muda isso.
3. **Valores:** adicional intermunicipal, tarifa de retorno, e se a divisão 75/20/5 vale sobre o adicional.
4. **Cidade-base:** quem define e com que frequência o motorista pode trocar.
5. **Espera:** se os 15 minutos de espera são pagos ou contam na jornada. Pelo PRD, tempo online conta.
6. **Cota por cidade:** um motorista de fora em volta não deve contar na cota da cidade onde está.
