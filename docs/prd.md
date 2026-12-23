# VMob: Documento Mestre de Requisitos de Produto (PRD)

Estratégia, Finanças, Operação, Compliance e Arquitetura

*O Vale em movimento!*

**Organização:** Axos Hub / Atlas Corporation  
**Autor:** Marcos Henrique, Arquiteto Digital e Fundador  
**Versão:** 3.1 | **Edição:** novembro de 2026 | Antigo Vale Car, agora VMob

## Sumário

- [Resumo executivo](#resumo-executivo)
- [1. Visão geral e escopo](#1-visão-geral-e-escopo)
- [2. Estratégia de lançamento e faseamento](#2-estratégia-de-lançamento-e-faseamento)
- [3. Modelo de receita, tarifas e fundo](#3-modelo-de-receita-tarifas-e-fundo)
- [4. Modelo financeiro e dimensionamento](#4-modelo-financeiro-e-dimensionamento)
- [5. Jornada de trabalho e prevenção de fadiga](#5-jornada-de-trabalho-e-prevenção-de-fadiga)
- [6. Formalização fiscal dos parceiros (MEI)](#6-formalização-fiscal-dos-parceiros-mei)
- [7. Múltiplas paradas e tempo de espera](#7-múltiplas-paradas-e-tempo-de-espera)
- [8. Avaliação, tags, bloqueio e governança de motoristas](#8-avaliação-tags-bloqueio-e-governança-de-motoristas)
- [9. Retaguarda: guincho, fundo e suporte](#9-retaguarda-guincho-fundo-e-suporte)
- [10. VMob Express (moto): passageiros e entregas](#10-vmob-express-moto-passageiros-e-entregas)
- [11. VMob Corporation (B2B)](#11-vmob-corporation-b2b)
- [12. Arquitetura técnica](#12-arquitetura-técnica)
- [13. Governança, conformidade e indicadores](#13-governança-conformidade-e-indicadores)
- [14. Riscos e mitigações](#14-riscos-e-mitigações)
- [15. Pontos em aberto e decisões pendentes](#15-pontos-em-aberto-e-decisões-pendentes)
- [16. Histórico de decisões](#16-histórico-de-decisões)
- [Anexos](#anexos): glossário, documentos de origem, mudanças desta versão e fontes

> **Como ler este documento.** Itens sem marcação são decisões do fundador. Quadros Sugestão são propostas minhas para validação, e quadros Em aberto são pontos ainda sem decisão. Quadros Atenção são alertas de gestão ou fatos externos; quando tocarem em lei ou imposto, confirme com advogado ou contador. Nada marcado como sugestão deve ser tratado como regra até ser aprovado.

Esta versão substitui a 3.0, que continua em `VMob [atualizado].pdf` como registro histórico. O [Anexo C](#c-mudanças-da-versão-30-para-a-31) lista o que mudou.

## Resumo executivo

A VMob (antigo Vale Car) é uma plataforma regional de mobilidade e logística para sete cidades do Vale do Paraíba (Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá), criada pela Axos Hub (Atlas Corporation). Num único aplicativo para o cliente, reúne transporte urbano de passageiros, entregas e transporte de passageiros por moto, e transporte executivo para empresas. A proposta de valor é tarifa transparente, suporte humano e uma divisão de receita que deixa 75% com o motorista.

### A VMob em uma página

| Tema | Definição |
|---|---|
| Verticais | VMob (urbana, carro), VMob Express (moto: entregas e passageiros), VMob Corporation (executivo, só empresas com CNPJ) |
| Apps | VMob (cliente), VMob Driver (motorista de carro), VMob Express Parceiro (motociclistas e entregadores) |
| Área | Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá |
| Divisão de receita | 75% motorista, 20% plataforma, 5% Fundo de Segurança e Proteção (igual em todas as cidades) |
| Pagamentos | VMob Pay: sistema próprio, com repositório e banco separados do VMob. Na corrida em dinheiro, o motorista recebe tudo em mãos e tem débito de 25% no saldo |
| Tarifa do carro | km: R$ 1,75 pico, R$ 1,60 fraco, R$ 1,85 madrugada; minuto R$ 0,35 (R$ 0,85 na chuva) |
| Tarifa dinâmica | o km de R$ 1,60 sobe para R$ 1,75 quando a densidade de chamadas da região passa do limite crítico; parâmetros próprios por cidade |
| Tarifa da moto | passageiro: mesmas faixas de km do carro; entrega: R$ 1,60/km fixo; minuto R$ 0,30 (R$ 0,50 na chuva) |
| Jornada | máximo de 12 h online em 24 h; descanso de 11 h; um dia de folga escolhido por semana; 6 dias seguidos e 24 h de folga obrigatória |
| Formalização | parceiro entra como CPF e tem 365 dias para virar MEI; depois, sem CNPJ, perde saque e novas corridas |
| Piloto | Taubaté, só carro, 120 motoristas cadastrados (cerca de 100 online por dia) |
| Meta e teto | meta de 1.800 motoristas e 400 motociclistas; teto de 2.000 e 500, imposto no banco de dados |
| Fundo de 5% | guincho 24h, seguro de cargas, apoio jurídico e sinistros, premiação de R$ 600 após 12 meses de lucro |
| Domínio | vmob.online |

### O que mudou nesta versão

- Área: a VMob atende só sete cidades. O Litoral Norte saiu, e Aparecida e Guaratinguetá entraram.
- Pagamentos: o VMob Pay é um sistema próprio. Carteira, split, saques e fundo saem do banco do VMob.
- Corrida em dinheiro: entrou nas regras, com débito de 25% no saldo do motorista.
- Domínio: vmob.online.
- MEI: o alerta foi refeito com os novos tetos de R$ 110 mil em 2027 e R$ 140 mil a partir de 2028.
- Regulação: os itens 5.5, 10.6 e 13.1 foram atualizados com o que foi encontrado em novembro de 2026.
- Piloto: o item 2.2 agora registra os canais de aquisição de passageiros, com a verba em aberto.
- Pontos em aberto: o capítulo 15 ganhou novos itens, inclusive os levantados na revisão de novembro de 2026.

### O que mudou na versão 3.0

- Tarifa do carro passou a variar por faixa de horário (pico, fraco, madrugada), e a moto passou a ter tarifa própria.
- Nova precificação dinâmica: além do horário, a densidade de chamadas em tempo real pode subir o km de R$ 1,60 para R$ 1,75, com regras por cidade (item 3.5).
- O Express agora leva passageiros além de entregas (a versão anterior proibia passageiros em duas rodas).
- O fundo de 5% ganhou usos: guincho, seguro de cargas, jurídico, sinistros e premiação de R$ 600.
- Espera em paradas: a partir do 6º minuto, R$ 0,35 por minuto.
- Corporation: contratação só por empresas, com fatura mensal consolidada por CNPJ.
- Novos capítulos: modelo financeiro com cenários, riscos, pontos em aberto, histórico de decisões e arquitetura de dados.

> **ATENÇÃO.** Dois alertas de gestão. (1) A tarifa do carro caiu na média: o valor de R$ 15,30 usado nos cálculos antigos vale hoje só para a madrugada. (2) O teto de faturamento do MEI sobe de R$ 81 mil para R$ 110 mil em 2027 e R$ 140 mil a partir de 2028. Um motorista com cerca de 30 corridas por dia fica dentro do teto de 2027 se a base for o repasse de 75%, mas acima dele se a base for o valor total da corrida. Os dois temas estão tratados nos capítulos 4 e 6.

## 1. Visão geral e escopo

### 1.1 O que é a VMob

A VMob é uma plataforma regional de mobilidade e logística, operada 24 horas por dia, 7 dias por semana, sobre a infraestrutura backend da Axos Hub. O nome se escreve VMob, junto. A área de operação são sete cidades do Vale do Paraíba, em linha pela Via Dutra: Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá. O Litoral Norte saiu da área em novembro de 2026.

### 1.2 Verticais

| Vertical | Serviço | Veículo | Quem contrata |
|---|---|---|---|
| VMob (Urbana) | Transporte individual de passageiros no dia a dia | Carro de passeio | Passageiro |
| VMob Express | Entregas expressas, encomendas, documentos sigilosos e transporte de passageiros | Moto | Passageiro, lojas e pessoas |
| VMob Corporation | Transporte executivo: aeroportos e intermunicipal | Sedan executivo | Somente empresas com CNPJ cadastrado |

### 1.3 Aplicativos e perfis

| Aplicativo | Perfil | Função principal |
|---|---|---|
| VMob | Cliente / passageiro | App único e unificado: urbano, entrega expressa e agendamento corporativo; avaliação e bloqueio de motoristas |
| VMob Driver | Motorista parceiro de carro | Aceite de corridas (Urbana e Corporation), saldo e repasses do VMob Pay, jornada, guincho |
| VMob Express Parceiro | Motociclista e entregador | Corridas de passageiro por moto, entregas, QR Code, prova de entrega |
| Painel administrativo | Equipe Axos Hub | Cadastro e homologação, tarifas, consulta do fundo no VMob Pay, indicadores, suporte, jurídico |
| Painel operacional do VMob Pay | Equipe Axos Hub (fase 1); motoristas e passageiros talvez depois | Sidebar com gráficos detalhados: entrada e divisão 75/20/5, cidades, motoristas, passageiros, melhores e piores horários por dia, semana e mês, reserva do fundo, estornos de clientes (motivos ainda em aberto), conciliação e uma aba Desenvolvimento (saúde do sistema e crescimento financeiro). Desde 25/11/2026 o painel também mostra dados do motorista (online por cidade e por hora, folgas, ficha com nota e reclamações), entregues pela VMob, sem o Pay ler o banco da VMob. Requisito em `docs/painel-operacional.md` do VMOB-PAY |

### 1.4 Fora de escopo nesta fase

- Operação fora das sete cidades do item 1.1.
- Despacho entre cidades: o pareamento é feito pela cidade de origem da corrida (o destino pode estar em cidade vizinha, ver item 3.5). A proposta [VMob Volta](vmob-volta.md) mudaria este ponto, mas ainda não foi aprovada.

> **DECIDIDO (23/11/2026).** O fundador mudou o pareamento: o motorista cadastrado e aprovado na VMob pega corrida em qualquer cidade liberada, pela **localização dele no momento** (embarque até 10 km em linha reta, raio a calibrar no piloto). Quem é de Pindamonhangaba e está em Taubaté pega corrida em Taubaté. Sem localização recente (2 minutos), vale a cidade de cadastro. A cota por cidade continua pela cidade de cadastro. Falta o jurídico confirmar se a regra de cada prefeitura (OTTV e similares) exige cadastro do motorista em cada município.
- Transporte de cargas pesadas, itens proibidos (ver capítulo 10) e dinheiro em espécie sem escolta.
- Vínculo empregatício com motoristas: eles são parceiros (CPF e depois MEI). A equipe de suporte é CLT.

### 1.5 Princípios de produto

- Transparência: preço fechado antes da corrida, com regras de espera e recálculo claras.
- Segurança: limite de jornada imposto pelo sistema, fundo de proteção e suporte humano.
- Sustentabilidade do parceiro: 75% da receita com o motorista e formalização assistida pela Solara.
- Simplicidade: interface escura, poucos elementos, marca simples e funcional.

## 2. Estratégia de lançamento e faseamento

O lançamento é gradual. O piloto valida o produto em uma cidade com um grupo controlado; só depois a operação cresce. O lançamento exige a base jurídica pronta (documento jurídico próprio do fundador).

### 2.1 Fases

| Fase | Escopo | Motoristas | Condição de entrada |
|---|---|---|---|
| 0. Preparação | Base jurídica, cadastro municipal, apps em produção, equipe de suporte | Nenhum | Documento jurídico concluído |
| 1. Piloto Taubaté | Só VMob Urbana (carro); suporte CLT dedicado | 120 cadastrados, cerca de 100 online por dia | Fase 0 concluída |
| 2. Beta | Mesma cidade, ampliando a base com motoristas pré-selecionados pela Atlas | Até 500 | Critérios de avanço atendidos (2.3) |
| 3. Expansão regional | Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá, em paralelo ao que couber | Meta 1.800 carros e 400 motos; teto 2.000 e 500 | Beta estável e capacidade de suporte |
| 4. Corporation | Rotas de aeroporto e contratos empresariais | Conforme demanda, dentro do teto | Precificação corporativa definida |

> **EM ABERTO.** A ordem das fases 3 e 4, a ordem de entrada de cada cidade e a entrada do Express (moto) no cronograma ainda não foram fixadas. O texto acima reflete o que foi discutido: piloto só com carro e expansão para as sete cidades. Com a saída do Litoral Norte, falta definir o novo foco da Corporation (capítulo 11).

### 2.2 Piloto de Taubaté

- Contingente: exatamente 120 motoristas homologados no dia 1, que correspondem a cerca de 100 online por dia mais 20% de reserva para cobrir descanso revezado.
- Modal: apenas carros de passeio. Express e Corporation entram depois.
- Suporte: equipe CLT dedicada com supervisor, acompanhando os motoristas iniciais.
- Conformidade: cadastro e taxas municipais alinhados à regulação da Prefeitura de Taubaté (modelo OTTV).
- Duração: 30 ou 60 dias (decisão pendente).
- Aquisição de passageiros: anúncios em redes sociais, cartazes em pontos de ônibus e, talvez, rádio. A corrida segue o preço estipulado no item 3.4, sem desconto de lançamento.

> **ATENÇÃO.** A [Lei 5.352/2017](https://taubate.sp.gov.br/anexos/leis/2017/5352.pdf) de Taubaté exige autorização prévia da Prefeitura para publicidade em cada ponto de ônibus. O programa Adote um Ponto de Ônibus, criado por essa lei, concede a exploração de publicidade a quem assina um termo de cooperação com a Prefeitura, com isenção das taxas de publicidade. Falta confirmar se o programa continua ativo e quais obrigações traz.

> **SUGESTÃO.** Dar um QR Code a cada canal, para medir o que traz passageiro de verdade, e deixar o rádio para depois, porque é o canal mais difícil de medir. Lançar por etapas, começando por poucos polos, como universidades e zonas comerciais, e ampliar conforme os carros derem conta. Sem desconto, o motivo para trocar de app precisa ser outro, como o suporte humano e os 75% do motorista. Comparar a tarifa com a da Uber e da 99 em Taubaté, simulando as mesmas rotas em horários diferentes: se ela sair mais barata, o preço vira o melhor argumento.

> **EM ABERTO.** Falta definir a verba de aquisição. Cada passageiro ativo deixa cerca de R$ 9,50 por mês para a plataforma (4 corridas x R$ 2,38, antes de taxas de pagamento e seguro). A R$ 20 por passageiro (hipótese), o gasto se paga em cerca de 2 meses, desde que a pessoa continue usando. Nesse custo, os 22.500 passageiros do cenário do piloto sairiam por R$ 450 mil, ou R$ 225 mil com 15 corridas por motorista por dia, e o modelo financeiro não tem linha de marketing.

### 2.3 Critérios de avanço entre fases

> **SUGESTÃO.** Critérios propostos para sair do piloto, a validar com o fundador. Eles transformam a decisão de crescer em medição, e não em intuição.

| Indicador | Meta sugerida | Por que importa |
|---|---|---|
| Nota média dos motoristas | 4,6 ou mais (mesmo gatilho da governança) | Qualidade percebida |
| Corridas por motorista por dia | Medir; premissa do modelo financeiro é 30 | Valida toda a conta financeira |
| Tempo de chegada do motorista | Definir meta com os dados reais do piloto | Experiência e cancelamentos |
| Taxa de cancelamento | Definir meta com os dados reais do piloto | Confiança e receita |
| Incidentes de segurança sem resposta | Zero | Segurança viária e reputação |
| Motoristas que cumprem as regras de jornada | Praticamente todos | Eficácia do bloqueio automático |
| Margem da plataforma por corrida | Cobre custos fixos mensais no ritmo previsto | Sustentabilidade |

### 2.4 Distribuição por cidade

O teto total de 2.000 motoristas de carro e 500 motociclistas é distribuído entre as cidades. A distribuição é imposta por regras no banco de dados (trigger no PostgreSQL), não apenas no aplicativo. Cada cidade tem sua própria cota, o que evita saturar uma cidade pequena. Como referência, Pindamonhangaba comportaria cerca de 60 motoristas e Taubaté começa com 120. As cotas das demais cidades devem ser definidas pelo tamanho do mercado, depois que o piloto mostrar a demanda real. O gatilho de tarifa dinâmica também é parametrizado por cidade (item 3.5).

## 3. Modelo de receita, tarifas e fundo

### 3.1 Divisão da receita (split)

Cada corrida é dividida automaticamente pelo VMob Pay, com a mesma regra em todas as cidades e verticais (na Corporation, ainda a confirmar no item 11.4). O VMob Pay é um sistema próprio, com repositório e banco Supabase separados do VMob: o VMob informa o valor da corrida e mostra saldo e repasses, e o VMob Pay calcula a divisão e guarda saldos e lançamentos.

| Destino | % | Finalidade |
|---|---|---|
| Motorista parceiro | 75% | Alta rentabilidade e retenção da frota. A única dedução é a parte do motorista no seguro por corrida |
| Plataforma (Axos Hub) | 20% | Impostos, advogados, folha, infraestrutura em nuvem, suporte e margem |
| Fundo de Segurança e Proteção | 5% | Guincho, seguro de cargas, apoio jurídico e sinistros, premiação |

**Corrida paga em dinheiro.** O motorista recebe 100% do valor em mãos, e o VMob Pay debita 25% do saldo dele (20% da plataforma e 5% do fundo). Na corrida de R$ 13,80, o motorista fica com R$ 10,35 e tem débito de R$ 3,45. Se o saldo negativo chegar ao limite, as corridas em dinheiro desse motorista ficam pausadas até a recarga por Pix; as corridas pagas pelo app continuam.

> **EM ABERTO.** Na corrida em dinheiro, faltam definir: o limite de saldo negativo (R$ 50,00 é só um exemplo), quando o dinheiro físico volta a ser liberado, se a parte do motorista no seguro entra no débito e o que acontece com o troco quando o motorista não tem saldo.

### 3.2 Seguro por corrida (pay-per-use)

O seguro é cobrado por corrida e embutido no valor. O custo é dividido em três partes iguais: passageiro, motorista e empresa. A parte do passageiro aparece no preço fechado; a do motorista é descontada do repasse; a da empresa sai da margem de 20%.

> **DECIDIDO (27/11/2026).** A seguradora é a **88i**, na modalidade **pay-per-use** (cobrança por corrida).
>
> **EM ABERTO.** Falta o valor do seguro por corrida, as coberturas da apólice (inclusive se ela atende ao seguro APP da Lei 13.640/2018, item 13) e a forma de integração com a 88i. Enquanto isso, os cálculos deste documento desconsideram o seguro.

### 3.3 Fundo de Segurança e Proteção (5%)

O fundo é formado pela retenção de 5% do faturamento bruto de todas as corridas do ecossistema. Ele existe para proteger quem trabalha na plataforma, e não é um bônus garantido nem lucro da empresa.

| Uso | O que cobre |
|---|---|
| Guincho 24h | Socorro mecânico por botão único no app, na área do Vale do Paraíba |
| Seguro de cargas (Express) | Reembolso do produto em caso de roubo ou avaria comprovada, até o limite da apólice |
| Apoio jurídico e sinistros | Assistência em ocorrências e processos envolvendo parceiros e a operação |
| Premiação | R$ 600,00 por motorista, paga depois de 12 meses de a empresa dar lucro |

**Regra da premiação.** Quem tem 12 meses na plataforma recebe R$ 600,00 integrais. Quem tem menos tempo recebe um valor proporcional.

> **SUGESTÃO.** Para o proporcional, sugiro contar meses completos de atividade: 6 meses recebem R$ 300,00, 3 meses recebem R$ 150,00 (R$ 50,00 por mês). Também sugiro que o pagamento só ocorra se o fundo tiver saldo acima de uma reserva mínima para guincho e sinistros, para a premiação nunca comprometer a proteção.

> **ATENÇÃO.** O mesmo fundo de 5% paga guincho, cargas, jurídico, sinistros e premiação. Sem um limite por categoria e uma reserva mínima, um mês ruim de sinistros pode esvaziar o fundo. Recomendo definir um orçamento por categoria (ver capítulo 9).

### 3.4 Tabela de tarifas

O valor por km do carro e da moto passageiro varia conforme a faixa de horário. A entrega de moto tem valor fixo.

| Faixa de horário | Horário | R$ por km (carro e moto passageiro) |
|---|---|---|
| Pico | 6h às 9h e 17h às 20h | R$ 1,75 |
| Madrugada | 0h às 5h | R$ 1,85 |
| Fraco | Todo o resto (5h às 6h, 9h às 17h, 20h às 24h) | R$ 1,60 |
| Gatilho por demanda | Em horário fraco, quando a densidade de chamadas da região passa do limite (item 3.5) | R$ 1,75 |
| Entrega de moto | Qualquer horário | R$ 1,60 fixo |

| Modal | Minuto sem chuva | Minuto com chuva |
|---|---|---|
| Carro | R$ 0,35 | R$ 0,85 (R$ 0,35 mais R$ 0,50 de adicional) |
| Moto (passageiro e entrega) | R$ 0,30 | R$ 0,50 (valor total, não é adicional) |

Fórmula: preço = km x valor do km da faixa + minutos x valor do minuto (com ou sem chuva) + espera excedente. O fuso é America/Sao_Paulo e o clima é lido pela automação (capítulo 12).

> **DECIDIDO (23/11/2026), carro.** O fundador simplificou o valor por km, que vale no lugar da tabela de faixas acima: R$ 1,70 por km em qualquer horário; corrida com mais de 15 km sai inteira a R$ 1,80 por km; madrugada (0h às 5h) a R$ 1,90 por km. Ainda em 23/11, corrida de até 3 km passou a R$ 2,00 por km em qualquer horário (implementado em `20261123000800_corrida_curta.sql`). O minuto continua R$ 0,35. **Com chuva** (decisão do fundador, 23/11/2026), o carro sai a R$ 2,00 por km e R$ 0,70 por minuto, de dia e de madrugada, em qualquer distância (o minuto era R$ 0,95 até 24/11/2026); a chuva é lida automaticamente (item 12.4). O pico deixa de ter valor próprio. A hora que vale é a do pedido. Gatilho de demanda, tarifa mínima e seguro continuam em aberto. Implementado em `supabase/migrations/20261123000300_corrida_longa.sql`. Moto e entrega seguem a tabela acima até nova decisão.

> **EM ABERTO.** Falta definir se a faixa vale pela hora da solicitação ou do embarque, e o que fazer quando a corrida atravessa a mudança de faixa. Sugestão: usar a hora da solicitação, porque o preço é fechado antes da corrida.

### 3.5 Precificação dinâmica por demanda

A VMob usa uma precificação dinâmica, previsível e adaptativa. O objetivo é dar liquidez ao motorista nos horários de menor movimento e garantir carros disponíveis nos momentos de alta demanda, mantendo tarifas justas para o passageiro em cada município.

| Nível | R$ por km | Quando atua | Efeito |
|---|---|---|---|
| Tarifa base (piso de ocupação) | R$ 1,60 | Horários fracos ou de baixa demanda | Mantém o veículo rodando, atrai passageiros pela competitividade e reduz a ociosidade do motorista sem comprometer os custos operacionais |
| Tarifa dinâmica (praça aquecida) | R$ 1,75 | Quando a demanda de chamadas atinge o limite crítico da região | Recompensa o motorista pelo aumento do fluxo e atrai mais frotas para onde as chamadas estão concentradas |

#### Gatilhos e regras do algoritmo

- Leitura por volume em tempo real: a mudança de R$ 1,60 para R$ 1,75 não depende exclusivamente do relógio, e sim da densidade de chamadas ativas.
- Pico atípico: se um horário normalmente calmo tiver uma concentração incomum de chamadas numa região (eventos, saída de faculdades, polos comerciais), o valor sobe automaticamente para R$ 1,75 naquela região.
- Parametrização por cidade: cada município tem regras e limites de disparo independentes, respeitando geografia e densidade populacional.

| Cidade | Perfil local | Ajuste do gatilho |
|---|---|---|
| Pindamonhangaba | Fluxo adensado e corridas de menor percurso | Sensibilidade maior, para reagir rápido a picos no centro e nos bairros principais |
| Taubaté | Volume constante ao longo do dia, áreas universitárias e zonas comerciais espalhadas | Equilibrado, para cobrir o volume contínuo |
| São José dos Campos | Longas distâncias, vias expressas e corredores corporativos | Dimensionado para boa remuneração em percursos de maior ticket médio |

**Integração intermunicipal.** O sistema calcula a corrida considerando a parametrização da cidade de partida, o que permite transição fluida em corridas que cruzam os limites entre Pindamonhangaba, Taubaté e São José dos Campos.

#### Como o gatilho convive com as faixas de horário

> **SUGESTÃO.** Interpretação adotada: o relógio continua valendo e o gatilho por demanda se soma a ele. (1) No pico (6h às 9h e 17h às 20h) o km é R$ 1,75 por padrão. (2) Fora do pico, o km é R$ 1,60, e sobe para R$ 1,75 se a densidade de chamadas da região passar do limite. (3) A madrugada (R$ 1,85) permanece, porque o resumo da regra dinâmica não a menciona. (4) A tarifa dinâmica tem teto em R$ 1,75: não há nível acima disso, o que protege o passageiro.

| Parâmetro | Proposta (a validar) |
|---|---|
| Região de medição | Células geográficas (por exemplo, hexágonos de cerca de 1 km), dentro de cada cidade |
| Métrica | Relação entre chamadas ativas e motoristas disponíveis na célula, ou chamadas sem pareamento por mais de alguns segundos |
| Limite crítico | Valor próprio de cada cidade, calibrado com os dados do piloto |
| Sustentação | Para subir, o limite deve se manter por alguns minutos (por exemplo, 3); para descer, a métrica deve ficar abaixo de um limite menor por outro período. Isso evita oscilação de preço |
| Preço ao passageiro | Preço fechado no momento do pedido, com aviso claro de alta demanda antes da confirmação |
| Para o motorista | Mapa de calor no VMob Driver mostrando as regiões aquecidas |
| Auditoria | Cada corrida grava o nível aplicado, o motivo (relógio ou demanda), a célula e a métrica |

> **EM ABERTO.** Faltam: o limite crítico de cada cidade; os parâmetros de Jacareí, Caçapava, Aparecida e Guaratinguetá (sugestão: começar com o perfil de Taubaté até haver dados); e se o gatilho também vale para a moto (a entrega segue fixa em R$ 1,60 por padrão).

> **EM ABERTO.** Corrida intermunicipal: a regra prevê preço pela cidade de partida, mas o pareamento continua pela cidade de origem, sem despacho entre cidades. Faltam: validar com o jurídico as regras municipais (OTTV) e estaduais (ARTESP) para terminar a corrida em outro município; definir o custo do retorno vazio (sugestão: adicional intermunicipal ou preço mínimo); como tratar o pedágio, que a fórmula do item 3.4 não prevê (a praça de Moreira César, na Dutra, custa R$ 17,10 para carro desde setembro de 2026); e se o motorista pode embarcar passageiro na cidade de destino na volta. A proposta [VMob Volta](vmob-volta.md) trata desse retorno, ainda sem aprovação.

### 3.6 Exemplos de corridas

Corrida de 6 km em 12 minutos, valores totais antes do split:

| Modal | Fraco (R$ 1,60) | Pico (R$ 1,75) | Madrugada (R$ 1,85) | Fraco com chuva |
|---|---|---|---|---|
| Carro | R$ 13,80 | R$ 14,70 | R$ 15,30 | R$ 19,80 |
| Moto passageiro | R$ 13,20 | R$ 14,10 | R$ 14,70 | R$ 15,60 |
| Moto entrega (fixo R$ 1,60) | R$ 13,20 | R$ 13,20 | R$ 13,20 | R$ 15,60 |

Outras distâncias no carro (tempo estimado de 2 minutos por km, faixa fraca, sem chuva):

| Distância | Tempo | Preço | Motorista (75%) | Plataforma (20%) | Fundo (5%) |
|---|---|---|---|---|---|
| 3 km | 6 min | R$ 6,90 | R$ 5,18 | R$ 1,38 | R$ 0,34 |
| 6 km | 12 min | R$ 13,80 | R$ 10,35 | R$ 2,76 | R$ 0,69 |
| 10 km | 20 min | R$ 23,00 | R$ 17,25 | R$ 4,60 | R$ 1,15 |
| 15 km | 30 min | R$ 34,50 | R$ 25,88 | R$ 6,90 | R$ 1,72 |
| 25 km | 50 min | R$ 57,50 | R$ 43,12 | R$ 11,50 | R$ 2,88 |

Os valores do split aparecem sem arredondamento de centavos. No sistema, motorista e fundo são arredondados e a plataforma absorve o resíduo (convenção sugerida), para a soma sempre fechar exata.

### 3.7 Pontos em aberto da tarifa

> **EM ABERTO.** Ainda sem definição: tarifa mínima por corrida e valor do seguro por corrida. A taxa de cancelamento (R$ 5,00) e a de no-show (R$ 5,00 mais a espera) foram decididas em 13/11/2026 (`docs/politica-cancelamento-estorno.md` do VMOB-PAY). Sem tarifa mínima, uma corrida de 500 m pode render poucos reais ao motorista.

## 4. Modelo financeiro e dimensionamento

Este capítulo estima a receita da plataforma em diferentes tamanhos de operação. É um modelo de planejamento, e não uma previsão: o resultado depende quase todo de quantas corridas cada motorista faz por dia, número que só o piloto vai revelar.

### 4.1 Premissas

| Premissa | Valor adotado | Origem |
|---|---|---|
| Corridas por motorista por dia | 30 (cenário base), com sensibilidade em 20 e 15 | Definido pelo fundador |
| Dias de operação por mês | 30 (operação 24 horas, todos os dias) | Definido pelo fundador |
| Motoristas cadastrados por motorista online | 1,2 (20% de reserva para o descanso revezado) | Definido pelo fundador |
| Corrida de referência | 6 km e 12 min no carro, sem chuva | Convenção do documento |
| Mix de corridas por faixa | 30% pico, 60% fraco, 10% madrugada | Hipótese minha, a validar |
| Preço médio da corrida de referência | R$ 14,22 (14,70 pico, 13,80 fraco, 15,30 madrugada) | Calculado a partir do mix |
| Imposto sobre a receita da plataforma | 16,33% (base: os 20% da plataforma) | Definido; base a confirmar com contador |
| Custos fixos da plataforma | R$ 70.000 por mês (advogado 30 mil, folha 20 mil, outras despesas 20 mil) | Definido pelo fundador |

> **ATENÇÃO.** O modelo não inclui as taxas de meio de pagamento (PIX e cartão), o seguro por corrida, o custo do mapa e da nuvem acima do previsto, nem comissões de aquisição de motoristas. Taxas de pagamento costumam ficar na casa de poucos por cento do valor transacionado: sobre o bruto, isso pode consumir uma parte relevante dos 20% da plataforma. Inclua esse custo antes de decidir a meta. O custo do VMob Pay (provedor BaaS e equipe) também fica fora do modelo. Para o Pix, o modelo de tarifa buscado (13/11/2026) é percentual na entrada e fixo no saque: na corrida de R$ 13,80, uma tarifa fixa de R$ 0,99 levaria 36% dos R$ 2,76 da plataforma, contra cerca de 5% com 0,99%.

> **SUGESTÃO.** Efeito da tarifa dinâmica no modelo: se 20% das corridas de horário fraco passarem a R$ 1,75, o preço médio da corrida de referência sobe de R$ 14,22 para cerca de R$ 14,33 (menos de 1%). O gatilho é uma ferramenta de liquidez, não de receita: não conte com ele para a meta financeira.

### 4.2 Cenários por tamanho da operação (30 corridas por motorista por dia)

| Cadastrados | Online por dia | Corridas por mês | Receita bruta mensal | Plataforma (20%) | Líquido da plataforma | Fundo (5%) |
|---|---|---|---|---|---|---|
| 120 | 100 | 90.000 | R$ 1,28 mi | R$ 0,26 mi | R$ 0,14 mi | R$ 0,06 mi |
| 500 | 417 | 375.000 | R$ 5,33 mi | R$ 1,07 mi | R$ 0,82 mi | R$ 0,27 mi |
| 1.250 | 1.042 | 937.500 | R$ 13,33 mi | R$ 2,67 mi | R$ 2,16 mi | R$ 0,67 mi |
| 1.800 | 1.500 | 1.350.000 | R$ 19,20 mi | R$ 3,84 mi | R$ 3,14 mi | R$ 0,96 mi |
| 2.000 | 1.667 | 1.500.000 | R$ 21,33 mi | R$ 4,27 mi | R$ 3,50 mi | R$ 1,07 mi |

Líquido da plataforma = 20% da receita bruta, menos 16,33% de imposto, menos R$ 70.000 de custos fixos. Linha de 120 cadastrados corresponde ao piloto; 1.800 corresponde à meta de motoristas; 2.000 ao teto.

### 4.3 Sensibilidade: o que acontece se cada motorista fizer menos corridas

| Cadastrados | 30 corridas por dia | 20 corridas por dia | 15 corridas por dia |
|---|---|---|---|
| 120 | R$ 0,14 mi | R$ 0,07 mi | R$ 0,04 mi |
| 500 | R$ 0,82 mi | R$ 0,52 mi | R$ 0,38 mi |
| 1.250 | R$ 2,16 mi | R$ 1,42 mi | R$ 1,05 mi |
| 1.800 | R$ 3,14 mi | R$ 2,07 mi | R$ 1,54 mi |

Valores: líquido mensal da plataforma. O piloto sozinho (120 cadastrados) dá pouco resultado e serve para validar o modelo, não para gerar lucro relevante.

### 4.4 Quantos motoristas para chegar à meta de lucro

A meta do fundador é um líquido de R$ 1 milhão a R$ 2 milhões por mês, calculado só sobre os 20% da plataforma (separado do fundo de 5%). A tabela mostra quantos motoristas cadastrados são necessários.

| Corridas por motorista por dia | Equilíbrio (líquido zero) | Líquido de R$ 1 milhão | Líquido de R$ 2 milhões |
|---|---|---|---|
| 30 | 39 | 600 | 1.160 |
| 20 | 59 | 899 | 1.740 |
| 15 | 78 | 1.199 | 2.320 |

Em outras palavras: com 30 corridas por dia, a meta de R$ 1 milhão pede cerca de 600 motoristas cadastrados, bem abaixo dos 1.800 da meta de frota. Com 15 corridas por dia, pede cerca de 1.200. O número de corridas por dia é, portanto, o indicador mais importante do piloto.

### 4.5 Renda do motorista e o limite do MEI

O motorista fica com 75% do preço da corrida. Considerando que ele trabalha 6 dias por semana (cerca de 25,7 dias por mês), a renda bruta de repasse seria:

| Corridas por dia | Repasse mensal | Repasse anual | Teto de R$ 81 mil (2026) | Teto de R$ 110 mil (2027) | Teto de R$ 140 mil (a partir de 2028) |
|---|---|---|---|---|---|
| 30 | R$ 8.227 | R$ 98.727 | Acima | Dentro | Dentro |
| 20 | R$ 5.485 | R$ 65.818 | Dentro | Dentro | Dentro |
| 15 | R$ 4.114 | R$ 49.364 | Dentro | Dentro | Dentro |

A tabela compara o repasse de 75% com cada teto. O ponto em que o motorista ultrapassa o limite depende do teto do ano e da base de cálculo, ainda a confirmar:

| Teto anual | Base: repasse de 75% | Base: valor total da corrida |
|---|---|---|
| R$ 81 mil (2026) | A partir de cerca de 25 corridas por dia | A partir de cerca de 19 corridas por dia |
| R$ 110 mil (2027) | A partir de cerca de 34 corridas por dia | A partir de cerca de 26 corridas por dia |
| R$ 140 mil (a partir de 2028) | A partir de cerca de 43 corridas por dia | A partir de cerca de 32 corridas por dia |

Passar do limite é um bom sinal de renda, mas cria o problema fiscal tratado no capítulo 6. É também um argumento forte de recrutamento: um motorista com 20 corridas por dia teria uma renda bruta próxima de R$ 5.500 por mês, antes dos custos do carro.

> **EM ABERTO.** Confirmar com o contador: (1) se a base de faturamento do MEI do motorista é o repasse de 75% ou o valor total da corrida; (2) se a base do imposto de 16,33% da plataforma é a comissão de 20% ou o valor bruto intermediado. As respostas mudam muito o resultado.

## 5. Jornada de trabalho e prevenção de fadiga

O objetivo é segurança viária: impedir que motoristas e motociclistas dirijam em estado de exaustão. As regras valem para carro e moto e são aplicadas pelo backend, nunca só pelo aplicativo.

### 5.1 Limite diário

Conta como tempo de volante qualquer período nos status Online ou Em Corrida. O parceiro pode acumular no máximo 12 horas dentro de uma janela móvel de 24 horas.

| Marco | Ação do sistema | Detalhe |
|---|---|---|
| 10 horas | Push informativo | Mostra o tempo restante e recomenda planejar o fim da jornada |
| 11h30 | Alerta preventivo de prioridade alta | Orienta concluir a última corrida em andamento |
| 12 horas | Logout automático e status Offline | Sem novos aceites |
| Liberação | 11 horas contínuas de descanso | O botão Ficar Online só volta depois do intervalo ininterrupto |

### 5.2 Limite semanal

- Depois de 6 dias consecutivos de atividade, o botão Online é travado por 24 horas contínuas.
- Dia ativo é qualquer dia com ao menos 1 corrida concluída com sucesso.
- No 5º dia contínuo, o painel do app mostra um alerta visual para o parceiro programar a folga.
- O descanso é revezado entre os motoristas, e a plataforma cadastra 20% a mais de parceiros para manter a cobertura.

### 5.3 Resumo das regras

| Parâmetro | Limite | Ação do sistema | Condição de liberação |
|---|---|---|---|
| Jornada diária | 12 h acumuladas em 24 h | Logout forçado e status Offline | 11 h contínuas de descanso |
| Alerta 1 | 10 h online | Push informativo | Não se aplica |
| Alerta 2 | 11h30 online | Alerta de encerramento | Concluir a corrida atual |
| Ciclo semanal | 6 dias consecutivos | Trava temporária do botão Online | 24 h contínuas de descanso |

### 5.4 Casos de borda e implementação

- Fonte do tempo: o servidor registra cada mudança de status (online, em corrida, offline) com horário próprio. O relógio do celular nunca é usado.
- Janela móvel: a cada checagem, somam-se os intervalos online das últimas 24 horas.
- Falha de conexão: se o app perder conexão, o último status conhecido vale até o servidor detectar a queda (tempo limite a definir).

> **SUGESTÃO.** Quando as 12 horas estourarem no meio de uma corrida, finalizar a corrida em andamento e só então bloquear novos aceites, para nunca deixar um passageiro na rua. Quanto ao descanso de 11 horas, sugiro que só conte tempo contínuo offline, sem somar intervalos curtos.

> **EM ABERTO.** Falta definir o tempo limite para considerar um motorista desconectado, e se um alerta de 11h30 deve respeitar o silêncio de notificações do telefone.

> **EM ABERTO.** A janela móvel e o descanso de 11 horas ainda não fecham por completo. Depois de 12 horas seguidas e 11 de descanso, a soma das últimas 24 horas ainda é de 12 horas, então o descanso real seria de 12 horas. Se as 11 horas zerassem o contador, daria para rodar 13 horas em 24. Sugestão: manter as duas regras e mostrar ao parceiro o horário exato de liberação, informado pelo servidor.

> **DECIDIDO (23/11/2026).** Implementado no banco (`supabase/migrations/20261123000100_jornada_e_ganhos.sql`):
> - Corrida que estoura as 12 horas termina normalmente; ao acabar, o motorista sai do ar em vez de voltar online.
> - Valem as duas regras (janela de 24 h abaixo de 12 h e 11 h contínuas de descanso); o "Ficar online" volta no horário que terminar depois, e o app mostra esse horário, calculado pelo servidor.
> - Folga: 6 dias seguidos com ao menos uma corrida concluída (fuso de São Paulo) travam o "Ficar online" a partir do dia seguinte, até completar 24 h contínuas fora do ar. 24 h fora do ar zeram a contagem. Quem está trabalhando não é tirado do ar pela folga.
> - Corrida só é aceita por motorista online e liberado, e uma tarefa a cada minuto tira do ar quem passou de 12 horas online.
> - Continuam em aberto: o tempo limite de desconexão e se o alerta de 11h30 respeita o silêncio do telefone.

> **DECIDIDO (25/11/2026).** Folga escolhida pelo motorista (`supabase/migrations/20261125000100_folga_escolhida.sql`):
> - A semana vai de segunda a domingo. O motorista escolhe um dia de folga por semana, na tela Jornada, até segunda às 18h, e pode trocar até esse prazo. Na segunda antes das 18h a escolha vale para a semana que começou (terça a domingo); depois, para a semana seguinte.
> - Quem não escolher fica com terça ou quarta, a que tiver mais vaga na cidade (tarefa toda segunda às 18h05).
> - Em cada dia, pelo menos 30% dos motoristas aprovados da cidade trabalham, arredondado para cima. Dia lotado some das opções. Pelo menos 1 motorista pode folgar em qualquer dia, para a folga nunca ficar impossível.
> - No dia de folga, das 0h às 24h, o "Ficar online" trava; quem está em corrida termina e sai do ar, quem está livre sai do ar em até 1 minuto.
> - A folga depois de 6 dias seguidos continua valendo.
> - A tela Jornada mostra também as horas de hoje e da semana e os dias com corrida.
> - Painel: a função `painel_motoristas` (só equipe ou `service_role`) entrega motoristas online, em corrida, sem sinal, de folga, em descanso e fora do ar por cidade, online por hora do dia, folgas da semana e a ficha curta de cada um (nome, cidade, situação, horas, folga, nota e reclamações sérias em 30 dias), sem posição, celular nem documentos. Online ou em corrida sem posição há mais de 3 minutos conta como "sem sinal". O caminho até o painel do VMob Pay segue em aberto no repositório do Pay.

### 5.5 Contexto regulatório

O projeto de regulamentação do trabalho por aplicativo é o PLP 152/2025, na Câmara dos Deputados. Segundo as fontes consultadas em novembro de 2026, a última movimentação localizada é de abril de 2026: a votação na comissão especial foi cancelada, e o substitutivo daquele momento tirou o limite de 12 horas e o botão de pânico obrigatório previstos antes. No STF, o Tema 1.291, sobre vínculo de emprego de motoristas de aplicativo, seguia sem julgamento em outubro de 2026. As principais plataformas já limitam o tempo online em 12 horas, com descanso menor. O descanso de 11 horas da VMob (definido em 22/11/2026) é mais rigoroso e tem a mesma duração do intervalo mínimo entre jornadas da CLT (art. 66), usado aqui só como referência, já que o parceiro não é empregado, o que reforça o posicionamento de segurança, mas deve ser comunicado com cuidado para não ser visto como perda de renda. Acompanhe o texto final da lei e a decisão do STF: se eles mudarem o cenário, esta seção precisa ser revisada.

## 6. Formalização fiscal dos parceiros (MEI)

Para a sustentabilidade tributária da operação, todo parceiro precisa se formalizar. A decisão do fundador é: o parceiro começa como pessoa física (CPF) e tem 12 meses para migrar para MEI. Vale para motoristas de carro e motociclistas.

### 6.1 Linha do tempo

| Momento | Evento | Ação do sistema |
|---|---|---|
| Dia 0 | Aprovação do cadastro como CPF | Inicia a contagem de 365 dias |
| A partir do 6º mês | Fase de orientação | A Solara envia lembretes mensais, informativos fiscais e guia passo a passo para abrir o MEI |
| Mês 11 (sugestão) | Aviso final | Contagem regressiva no app e contato do suporte com quem ainda não tem CNPJ |
| Dia 365 sem CNPJ válido | Prazo encerrado | Bloqueia novos saques do saldo no VMob Pay e o aceite de novas corridas, até a regularização |

**Regularização:** ao validar um CNPJ MEI ativo e compatível, o sistema libera de imediato saques e corridas. O valor já retido no saldo do VMob Pay continua do parceiro.

> **EM ABERTO.** Com o VMob Pay separado, o saldo do parceiro fica no razão do VMob Pay, fora do VMob; na fase 1 não há subconta por motorista no provedor, salvo se o jurídico exigir. Falta validar com o jurídico se o saque pode ser bloqueado por motivo fiscal, e definir se a recarga continua disponível nesse período. Sugestão: bloquear só novas corridas.

### 6.2 O limite de faturamento do MEI

Segundo as fontes consultadas em novembro de 2026, a lei sancionada em 21 de outubro de 2026 (origem: PLP 186/2026) eleva o teto de faturamento do MEI, hoje de R$ 81 mil por ano (cerca de R$ 6.750 por mês), para R$ 110 mil em 2027 e R$ 140 mil a partir de 2028. Como mostra o capítulo 4, um motorista com cerca de 30 corridas por dia faturaria perto de R$ 99 mil por ano de repasse, ou cerca de R$ 132 mil se a base for o valor total da corrida. Ultrapassar o limite obriga a migrar para outro enquadramento (por exemplo, microempresa no Simples Nacional).

> **ATENÇÃO.** Os novos tetos reduzem o risco, mas não o eliminam: se a base for o valor total da corrida, quem faz 30 corridas por dia fica acima do teto em 2027. O documento não deve prometer que o MEI resolve a situação fiscal do parceiro. As fontes são reportagens: confirme com o contador o número e o texto final da lei.

> **SUGESTÃO.** Manter a decisão do MEI, mas (1) calcular no sistema o faturamento acumulado de cada parceiro, (2) avisar quando ele chegar a 80% do limite, e (3) aceitar outro CNPJ ativo (microempresa) como alternativa válida para destravar saques e corridas. Assim a trava cumpre o objetivo fiscal sem punir quem cresceu.

> **EM ABERTO.** Confirmar com o contador a atividade (CNAE) compatível para cada modal: motorista de aplicativo, motociclista de passageiros e entregador. As regras podem diferir.

## 7. Múltiplas paradas e tempo de espera

Regras para corridas com paradas intermediárias (por exemplo supermercado, farmácia, conveniência), que protegem o tempo e a renda do motorista.

### 7.1 Diretrizes gerais

- Máximo de 2 paradas intermediárias por corrida, além do destino final.
- A parada serve para embarque ou desembarque rápido, ou retirada expressa de objetos. Compras longas exigem a taxa de espera estendida.
- Qualquer mudança no número de paradas ou no destino durante a viagem aciona o recálculo da tarifa por distância e tempo previstos, mostrado ao passageiro antes de valer.

### 7.2 Protocolo de espera

| Tempo de espera | Status | Ação do sistema | Impacto financeiro |
|---|---|---|---|
| 0 a 5 min | Franquia gratuita | Contador visível no app | Incluso na tarifa |
| 6 a 9 min | Espera excedente | Push ao passageiro e recálculo do valor | R$ 0,35 por minuto excedente |
| 10 min ou mais | Tolerância atingida | Libera ao motorista o botão de encerramento parcial | Proporcional ao trajeto mais a espera acumulada |

Fórmula da espera: minutos cobrados = espera total menos 5 minutos; valor = minutos cobrados x R$ 0,35. Exemplos: 8 minutos de espera custam 3 x R$ 0,35 = R$ 1,05; 10 minutos custam 5 x R$ 0,35 = R$ 1,75.

**Encerramento parcial.** Se o passageiro não voltar em 10 minutos, o motorista tem o direito contratual de encerrar a corrida no local da parada. Ele recebe o valor proporcional ao trajeto percorrido somado ao tempo de espera acumulado.

> **SUGESTÃO.** Marcar o início da espera pela chegada do carro ao local (cerca), com horário do servidor e registro visível aos dois lados. A taxa de espera integra a tarifa e segue o split de 75/20/5.

> **DECIDIDO (13/11/2026).** No encerramento parcial, o passageiro paga o proporcional do trajeto mais a espera, e a diferença para o preço fechado volta por estorno. Falta definir a relação com o seguro.

## 8. Avaliação, tags, bloqueio e governança de motoristas

A avaliação é bidirecional: o passageiro avalia o motorista e o motorista avalia o passageiro, de 1 a 5 estrelas. A nota alimenta o matching e a governança de qualidade.

### 8.1 Tags de avaliação

| Nota | Tags disponíveis |
|---|---|
| 4 e 5 estrelas | Carro limpo e confortável; Simpatia e respeito; Boa condução; Música e clima agradável |
| 1 a 3 estrelas (motivo obrigatório) | Veículo sujo ou danificado; Motorista grosseiro ou inadequado; Condução perigosa ou excesso de velocidade; Rota ineficiente ou atraso injustificado |

### 8.2 Bloqueio preventivo (não parear novamente)

- O usuário aciona o botão Bloquear motorista na tela de fim da corrida, na avaliação ou no histórico de viagens.
- O bloqueio é silencioso: o motorista não recebe aviso, evitando constrangimento e retaliação.
- O backend grava o bloqueio na tabela `user_blocks` (quem bloqueou e quem foi bloqueado). O matching nunca mais os pareia, em transporte ou entrega.
- O motorista tem a mesma opção de bloquear passageiros.

### 8.3 Governança e reciclagem

| Gatilho | Ação |
|---|---|
| Média móvel de estrelas abaixo de 4,6 | Alertas preventivos e encaminhamento ao módulo de orientação da Solara |
| Reincidência de Condução perigosa ou Motorista grosseiro | Alerta interno à equipe para bloqueio temporário e reavaliação cadastral |
| Taxa de bloqueios preventivos acima da média da região | Avaliação manual do perfil e possível reciclagem compulsória |

> **SUGESTÃO.** Para a nota ser justa: usar uma janela de 100 corridas (ou 90 dias, o que for maior), só aplicar o gatilho de 4,6 depois de 20 avaliações, e liberar a avaliação dos dois lados ao mesmo tempo para evitar notas de retaliação. Definir 'reincidência' como 3 ocorrências em 30 dias, a validar.

> **EM ABERTO.** Falta definir a janela da média móvel e o mínimo de avaliações.

> **DECIDIDO (25/11/2026).** Escada de medidas, explicada ao motorista na tela "Regras de conduta" do VMob Driver. Por enquanto a equipe aplica as medidas à mão; o sistema não suspende nem exclui sozinho.
>
> | Degrau | Quando | O que acontece |
> |---|---|---|
> | 1. Orientação | Média abaixo de 4,6 ou primeira reclamação séria | Aviso no app e orientação da Solara |
> | 2. Advertência | 3 reclamações sérias em 30 dias | Registro formal e conversa com a equipe |
> | 3. Suspensão | Nova reclamação séria depois da advertência | De 3 a 7 dias sem ficar online |
> | 4. Exclusão | Nova reclamação séria depois da suspensão | Descredenciamento definitivo |
>
> - Reclamação séria: avaliação com o motivo condução perigosa ou motorista grosseiro, ou reclamação feita à equipe.
> - Casos graves pulam a escada, com suspensão imediata enquanto a equipe apura, e podem terminar em exclusão direto: assédio, violência ou ameaça, dirigir alcoolizado ou sob efeito de drogas, discriminação, outra pessoa dirigindo o carro e fraude.
> - Defesa: antes de suspensão ou exclusão, o motivo vai para o e-mail do cadastro e o motorista tem 7 dias para responder. Nos casos graves, a defesa é ouvida durante a apuração. Suspensão e exclusão são sempre decididas por uma pessoa da equipe (LGPD, art. 20).
> - Sem reclamação séria por 90 dias, o motorista volta ao começo. A exclusão é definitiva.

## 9. Retaguarda: guincho, fundo e suporte

### 9.1 Guincho 24h

- Botão único no app (Socorro Mecânico / Guincho 24h), disponível ao parceiro durante a jornada.
- Cobertura focada em panes e ocorrências na região do Vale do Paraíba.
- Custeio integral ou subsidiado pelo Fundo de Segurança e Proteção.
- Fluxo sugerido: pedido no app, localização enviada automaticamente, parceiro de guincho acionado, tempo estimado mostrado ao motorista e à central, confirmação de atendimento.

> **EM ABERTO.** Faltam: a empresa parceira de guincho, a regra de elegibilidade (todo parceiro ou só quem está em dia), o limite de quilômetros e de acionamentos por motorista por ano, e se o passageiro a bordo recebe transporte alternativo.

### 9.2 Governança do fundo de 5%

O fundo cresce com o volume de corridas. A tabela mostra quanto ele arrecadaria por mês em cada cenário (30 corridas por motorista por dia) e quanto custaria pagar a premiação de R$ 600 a todos os cadastrados, uma vez.

| Cadastrados | Arrecadação mensal do fundo | Premiação cheia para todos (R$ 600 cada) | Premiação como parte de um mês de fundo |
|---|---|---|---|
| 120 | R$ 63.990 | R$ 72.000 | 113% |
| 500 | R$ 266.625 | R$ 300.000 | 113% |
| 1.250 | R$ 666.562 | R$ 750.000 | 113% |
| 1.800 | R$ 959.850 | R$ 1.080.000 | 113% |

Em qualquer tamanho de operação, pagar R$ 600 a todos os motoristas custa cerca de 1,1 mês de arrecadação do fundo. A premiação é suportável, mas só se o fundo não estiver comprometido com sinistros.

> **SUGESTÃO.** Criar um orçamento por categoria dentro dos 5%: guincho, sinistros e jurídico, seguro de cargas e premiação, com uma reserva mínima intocável. Pagar a premiação apenas com o saldo que exceder a reserva. Publicar a regra aos parceiros para evitar a expectativa de um bônus garantido.

> **EM ABERTO.** Falta definir se a premiação é paga uma vez ou a cada ano, em que data, e quem decide que a empresa está dando lucro (critério e auditoria). Há também a hipótese de usar parte da reserva para cobrir custos da empresa no início da operação: se for adotada, deve virar regra escrita e transparente aos parceiros.

### 9.3 Suporte humano

- Equipe CLT dedicada, com supervisor, acompanhando os motoristas do piloto.
- A Solara apoia com orientação, lembretes fiscais e treinamento dos motoristas de baixo desempenho.
- Canais de atendimento ao passageiro e ao parceiro, com prioridade para segurança e acidentes (a definir na operação).

## 10. VMob Express (moto): passageiros e entregas

O VMob Express usa o aplicativo VMob Express Parceiro e atende dois serviços de moto: transporte de passageiros e entrega de mercadorias de terceiros. Desde a versão 3.0, o serviço de passageiros por moto faz parte do escopo.

### 10.1 Tarifa

| Serviço | R$ por km | Minuto sem chuva | Minuto com chuva |
|---|---|---|---|
| Moto passageiro | R$ 1,60 fraco, R$ 1,75 pico, R$ 1,85 madrugada | R$ 0,30 | R$ 0,50 total |
| Entrega | R$ 1,60 fixo | R$ 0,30 | R$ 0,50 total |

| Distância | Tempo (2 min/km) | Passageiro, faixa fraca | Passageiro, pico | Entrega |
|---|---|---|---|---|
| 3 km | 6 min | R$ 6,60 | R$ 7,05 | R$ 6,60 |
| 6 km | 12 min | R$ 13,20 | R$ 14,10 | R$ 13,20 |
| 10 km | 20 min | R$ 22,00 | R$ 23,50 | R$ 22,00 |

Sem chuva. Mesmo split de 75/20/5. A jornada de 12 horas e o descanso valem também para motociclistas.

### 10.2 Entregas de terceiros: modelo e responsabilidade

- A Axos Hub atua somente como intermediadora tecnológica entre a loja remetente, o parceiro (CPF ou MEI) e o destinatário.
- A responsabilidade civil e criminal sobre conteúdo, legitimidade, embalagem e integridade dos produtos é do estabelecimento remetente.
- Itens proibidos: inflamáveis, substâncias ilícitas, armas de fogo, dinheiro em espécie sem escolta de valores e qualquer item que exija licença de transporte incompatível com duas rodas.

### 10.3 Homologação de lojas (KYC corporativo)

- Validação de CNPJ ativo, Inscrição Municipal ou Estadual, endereço físico verificado e responsável legal.
- Aceite obrigatório dos Termos de Serviço de Logística de Terceiros (prazos de coleta, acondicionamento de embalagens e ressarcimentos).

### 10.4 Fluxo do pedido de entrega

| Etapa | Evento | Evidência exigida |
|---|---|---|
| 1. Criado | Loja ou cliente solicita a entrega | Origem, destino, tipo de item, valor declarado |
| 2. Aceito | Motociclista aceita | Identificação do parceiro |
| 3. Coletado | Retirada na loja | QR Code do pedido e/ou foto do pacote lacrado |
| 4. Em trânsito | Rota até o destinatário | Telemetria em tempo real |
| 5. Entregue | Entrega ao destinatário | PIN ou código do destinatário, ou assinatura digital no app |
| 6. Concluído | Repasse liberado | Prova de entrega registrada |

Sem a prova de entrega válida, o pedido não é concluído.

### 10.5 Seguro de cargas leves

O fundo de 5% reembolsa o custo do produto em casos de roubo ou avaria comprovada no trajeto, até o limite das apólices de proteção da plataforma, e isenta o entregador de cobranças indevidas.

### 10.6 Transporte de passageiros por moto

A atividade profissional de mototáxi e de motofrete é regulada por lei federal (Lei 12.009/2009) e por regras municipais, que costumam exigir curso especializado, equipamentos de segurança e autorização do município. Essas exigências precisam entrar no cadastro e na homologação do motociclista antes do lançamento do serviço.

> **ATENÇÃO.** O cenário jurídico mudou em 2025 e 2026. O STF invalidou a lei paulista 18.156/2025, que condicionava o serviço à autorização dos municípios, e a regulamentação da capital segue em disputa na Justiça. Taubaté tem lei própria de mototáxi (Lei 4.925/2014). Revalide as exigências acima com o jurídico antes de lançar o serviço.

> **EM ABERTO.** Falta: validar com o jurídico a regulação de cada cidade para passageiro em moto; definir capacete e equipamento do passageiro, seguro de acidentes pessoais do passageiro, e se o passageiro de moto aparece no app VMob na mesma tela do carro. Falta também o limite de cobertura do seguro de cargas por pedido.

## 11. VMob Corporation (B2B)

A VMob Corporation é um serviço executivo exclusivo para empresas: só empresas com CNPJ cadastrado podem contratar. Combina conforto de padrão alto com faturamento corporativo.

> **EM ABERTO.** A Corporation era voltada ao Litoral Norte, que saiu da área. Falta definir o novo foco e se as rotas para aeroportos, com destino fora das sete cidades, continuam no escopo. Sugestão: focar em indústrias e polos de tecnologia do eixo da Dutra, como o documento do VMob Pay já indica para as contas corporativas.

### 11.1 Cadastro e contratação

- A empresa se cadastra com CNPJ e responsável legal, validados pela plataforma (mesma lógica do KYC corporativo do Express).
- A empresa autoriza os funcionários que podem solicitar corridas.
- Pagamento por fatura mensal consolidada por CNPJ: todas as corridas do mês, de todos os funcionários, numa só cobrança.
- A fatura deve detalhar data, trecho, funcionário, valor e, se a empresa quiser, centro de custo.

### 11.2 Frota homologada

| Modelo | Categoria | Perfil |
|---|---|---|
| Toyota Corolla | Sedan médio executivo | Conforto superior e alta confiabilidade mecânica |
| Honda Civic | Sedan médio executivo | Design refinado e excelente espaço interno |
| Chevrolet Cruze | Sedan médio executivo | Tecnologia embarcada e rodagem suave |
| Volkswagen Virtus | Sedan compacto premium | Excelente espaço para pernas e porta-malas amplo |

- Idade do veículo de 3 a 5 anos.
- Cores permitidas: preto, prata, cinza grafite, branco e azul escuro.
- Ar-condicionado obrigatório, bancos de couro ou sintéticos, películas escuras dentro do limite legal e carregadores USB no banco traseiro.

### 11.3 Experiência de viagem

- Porta a porta: o motorista busca o executivo na residência, empresa ou empreendimento nas sete cidades e vai direto ao destino, ao aeroporto (Guarulhos, Congonhas, Viracopos) ou ao trecho intermunicipal.
- Ida e volta: a reserva dos dois trechos é feita numa única interface.
- Voos: o sistema acompanha o número do voo em tempo real e reajusta o horário de embarque em caso de atraso ou antecipação.
- Casamento de retorno: o algoritmo conecta passageiros de ida e volta no mesmo trecho, evitando quilometragem vazia e aumentando a renda do motorista.

### 11.4 Precificação (em definição)

O fundador ainda não definiu como cobrar. O quadro abaixo compara as três formas mais comuns, para apoiar a decisão.

| Modelo | Como funciona | Vantagens | Cuidados |
|---|---|---|---|
| A. Tabela fixa por trecho | Preço fechado por rota (por exemplo, Taubaté a Guarulhos), com tabela por aeroporto e cidade | Previsível para a empresa; simples de vender e de faturar | Exige estudo de custo por rota, pedágios e tempo de espera |
| B. Km e minuto executivo | Mesma lógica do carro, com valores próprios mais altos | Reaproveita o motor de tarifa e as faixas de horário | Preço varia com trânsito; menos previsível para a empresa |
| C. Contrato mensal | Condições negociadas por empresa, com volume mínimo e desconto | Receita recorrente; fidelização | Exige comercial dedicado e contrato jurídico |

> **SUGESTÃO.** Começar com o modelo A para aeroportos e trechos longos (o que a empresa mais valoriza é o preço fechado) e o modelo B para corridas urbanas executivas, deixando o modelo C para depois do piloto. Isso exige que a cobertura do retorno do motorista (ida e volta) já esteja embutida na tabela.

> **EM ABERTO.** Falta definir: a tarifa da Corporation; se o split de 75/20/5 vale igual; regras de cancelamento e de atraso de voo; emissão de nota fiscal e prazo de vencimento da fatura; e se há limite de crédito por empresa.

## 12. Arquitetura técnica

### 12.1 Visão geral

| Camada | Tecnologia / abordagem |
|---|---|
| Aplicativos | VMob, VMob Driver e VMob Express Parceiro (Android e iOS), com mapa Mapbox em estilo escuro |
| Backend de dados | PostgreSQL / Supabase, em projeto próprio e exclusivo da VMob (ref `perrnmuiqrgcsomsebzx`), com regras de negócio críticas em funções e triggers. O schema muda só por migration versionada em `supabase/migrations/` |
| Automação | n8n para orquestração (clima, notificações, lembretes fiscais) |
| Serviços | Python / FastAPI para tarifa, matching, jornada e integrações |
| IA | Solara embutida: orientação ao parceiro, lembretes fiscais e reciclagem |
| Pagamentos | VMob Pay: sistema separado, com repositório (VMOB-PAY) e banco Supabase próprios (ref `odwmcqttpaunmferkrlu`); provedor de pagamento: Woovi (23/11/2026), conta aberta em 24/11/2026 e aprovada em 01/12/2026; recebimento do Pix ligado no Pay em 01 e 02/12/2026 (webhooks, criação das cobranças e conciliação de hora em hora), conferidos em 02/12/2026 com dinheiro real o Pix pago, o cancelamento grátis e o cancelamento com taxa; faltam os outros casos (encerramento parcial, extras, Pix pago depois de vencer) |
| Domínio | vmob.online; o VMob Pay fica em subdomínio, com nome a confirmar (sugestão: pay.vmob.online) |

### 12.2 Módulos de negócio

| Módulo | Responsabilidade |
|---|---|
| Matching | Parear corrida e motorista na cidade de origem, respeitando bloqueios, status e jornada |
| Tarifa | Calcular preço fechado por modal, faixa de horário, chuva, paradas e espera |
| Tarifa dinâmica | Medir a densidade de chamadas por célula e cidade, aplicar o gatilho com sustentação e registrar o motivo |
| Jornada | Controlar tempo online, descanso de 11 horas e ciclo semanal |
| Fiscal | Prazos de formalização, validação de CNPJ MEI, bloqueio de corridas e aviso ao VMob Pay para o bloqueio de saque |
| Avaliação e governança | Notas, tags, bloqueios e gatilhos de reciclagem |
| Integração com o VMob Pay | Enviar o valor de cada corrida, receber o estado do pagamento e mostrar saldo e repasses. Split, saques, fundo de 5% e premiação ficam no VMob Pay |
| Express | Pedidos de entrega, QR Code, prova de entrega e seguro de cargas |
| Corporation | Cadastro de empresas, reservas, monitoramento de voo e fatura mensal |
| Guincho | Acionamento, localização e acompanhamento do atendimento |

### 12.3 Isolamento

- Banco de dados: bases e esquemas separados por vertical, para que falha ou pico numa não afete as outras.
- Dinheiro: carteira, split e razão contábil ficam só no banco do VMob Pay, nunca no banco do VMob. A integração é um contrato entre dois sistemas.
- Repositórios: código organizado por módulo e serviço, privado, sem acoplamento desnecessário.
- Deploy: ambientes independentes em contêineres (Dockerfile), permitindo atualizações cirúrgicas sem indisponibilidade geral.

### 12.4 Clima e mapa

- A automação lê periodicamente uma API meteorológica. Ao detectar chuva na malha urbana da cidade, ativa a tarifa de chuva nas solicitações da área afetada.
- Cada corrida registra a flag de chuva e a fonte da leitura, para auditoria de disputas.

> **DECIDIDO (23/11/2026).** Implementado em `supabase/migrations/20261123000900_chuva.sql`: o Supabase lê o Open-Meteo (gratuito, sem chave) no centro de cada cidade liberada a cada 10 minutos (pg_cron e pg_net). Conta como chuva a chuva ou garoa medida no momento (precipitação acima de zero ou código de tempo de chuva, garoa ou trovoada); céu nublado e previsão não contam. Vale a cidade mais próxima do embarque, até 25 km, com leitura de até 30 minutos; sem leitura recente, o preço é o normal. O passageiro vê o aviso de chuva antes de confirmar.

> **DECIDIDO (24/11/2026).** Uma corrida de 18,3 km em Pindamonhangaba foi cobrada com chuva num dia seco: o Open-Meteo é um modelo e marcava garoa de 0,1 mm. Desde `supabase/migrations/20261124000200_chuva_ajuste.sql`, só é chuva quando a chance de chuva é de 75% ou mais **e** caem 0,5 mm ou mais nos 15 minutos da leitura (cerca de 2 mm/h); o código de tempo não decide mais, e sem a chance na resposta não é chuva. A chance fica guardada em `city_weather.chance_chuva_pct`. O minuto da chuva caiu para R$ 0,70: aquela corrida sai R$ 59,70 com chuva e R$ 44,49 seca às 18h.
- Mapbox: navegação, telemetria em tempo real, recálculo dinâmico de rota e estilo escuro, que reduz a fadiga visual à noite e economiza bateria em telas AMOLED.

### 12.5 Limites e regras no banco de dados

- O teto de 2.000 motoristas de carro e 500 motociclistas é imposto por trigger no PostgreSQL, com cota por cidade.
- Jornada, bloqueios fiscais e bloqueios preventivos são calculados no servidor, nunca só no aplicativo.
- Preço fechado: a estimativa é gravada antes da corrida, junto com o nível de tarifa aplicado e o motivo (relógio ou demanda).
- Corridas intermunicipais usam a parametrização da cidade de partida; o pareamento segue pela cidade de origem.
- Corridas intermunicipais estão liberadas (fundador, 02/12/2026). Depois de deixar o passageiro em outra cidade, o motorista pega outra corrida lá, se quiser: ele recebe os pedidos a até 10 km da posição dele, desde que o embarque seja numa cidade liberada.

### 12.6 Modelo de dados (entidades principais)

| Entidade | Campos-chave (sugestão) |
|---|---|
| Usuário e parceiro | id, tipo (passageiro, motorista, motociclista, loja, empresa), cidade, status, data de aprovação, CNPJ MEI. O bloqueio preventivo fica na tabela `user_blocks` (quem bloqueou, quem foi bloqueado, corrida), no lugar da lista `blacklisted_driver_ids`, para que cada bloqueio seja auditável |
| Sessão de turno | parceiro, status (online, em corrida, offline), início, fim; base da jornada |
| Corrida | modal, cidade, faixa de horário, chuva, km, minutos, preço fechado, paradas, espera, forma de pagamento, referência e estado do pagamento no VMob Pay |
| Densidade de demanda | cidade, célula, chamadas ativas, motoristas disponíveis, nível aplicado, horário |
| Avaliação | corrida, nota, tag, autor, alvo |
| Pedido de entrega | loja, origem, destino, QR Code, prova de entrega, valor declarado, sinistro |
| Reserva corporativa | empresa, funcionário, trecho, voo, fatura mensal |

Carteira e fundo (lançamentos por corrida, saques, saldo e premiações) não entram neste modelo: ficam no banco do VMob Pay.

### 12.7 Padrões de produto, segurança e entrega

- Interface com cabeçalho no azul da logo e centro por app (gelo no passageiro, grafite no motorista), tipografia Inter, raio de 6 px nos blocos e 3 px nos itens, botão em pílula, poucas cores, sem emojis.
- Marca: logos oficiais em `axos-design/brand/logos/vmob-passageiro.svg` e `vmob-motorista.svg` (fundador, 22/12/2026): carro e V brancos, MOB e a palavra Passageiro ou Motorista em verde `#04D26E`, sobre o azul `#051642`. Ícones das lojas: azul com pino (passageiro) e verde com volante (motorista). O verde representa o Vale do Paraíba. Os botões dos apps e do painel usam o verde da logo com texto azul.
- Dados pessoais tratados conforme a LGPD, com acesso por papéis e registro de auditoria.
- Backend auditável desde a primeira migration: trilha somente inclusão encadeada por hash SHA-256, dado pessoal mascarado no log e perfil de auditor só leitura. O objetivo é chegar preparado à ISO/IEC 27001 e à ISO/IEC 27701; o mapa de controles fica em `docs/backend/controles-iso.md`.
- Deploy somente por Dockerfile, repositórios privados, ambientes separados por vertical.

## 13. Governança, conformidade e indicadores

### 13.1 Conformidade legal

- Estrutura cadastral e recolhimento de taxas municipais alinhados às diretrizes da prefeitura de cada cidade; no piloto, Prefeitura de Taubaté (OTTV).
- A parte jurídica está num documento próprio do fundador e é pré-requisito do lançamento.
- Termos de uso para passageiro, parceiro, loja e empresa, com política de privacidade (LGPD).
- Acompanhamento da regulação federal do trabalho por aplicativo e adaptação das regras de jornada, se necessário.
- Cadastro conforme a Lei 13.640/2018, nos municípios que regulamentam o serviço: CNH de categoria B ou superior com a informação de atividade remunerada, certidão negativa de antecedentes, CRLV em dia e veículo dentro dos requisitos de idade e características. A lei também manda os municípios exigirem seguro de Acidentes Pessoais a Passageiros (APP) e inscrição do motorista no INSS como contribuinte individual.

> **DECIDIDO (24/11/2026), carro do motorista.** O veículo precisa ter no máximo 15 anos de uso, pelo ano do modelo (em 2026, modelo 2011 ou mais novo), ar-condicionado funcionando e 4 portas. Ar e portas são declarados pelo motorista e conferidos pela equipe no CRLV. O servidor recusa o envio e a aprovação fora da regra (`supabase/migrations/20261124000300_requisitos_do_veiculo.sql`), e o app mostra todos os requisitos antes de o motorista começar o cadastro. Revalidação de quem já foi aprovado, prazo da análise e validade da certidão de antecedentes seguem em aberto. A frota executiva (item 11.2) mantém a própria regra.

> **EM ABERTO.** A norma de Taubaté para operadoras de aplicativo (OTTV) citada neste documento não foi localizada nas fontes consultadas em novembro de 2026, e este PRD ainda não detalha a lista de documentos da homologação. Falta confirmar com o jurídico o que vale em cada cidade, inclusive o seguro APP, que pode ser requisito de lançamento.

### 13.2 Indicadores de acompanhamento

| Indicador | Para que serve |
|---|---|
| Corridas por motorista por dia | Base de toda a conta financeira |
| Nota média e distribuição de notas | Qualidade e gatilho de reciclagem |
| Tempo médio de chegada e cancelamentos | Experiência do passageiro |
| Motoristas online contra cadastrados | Oferta efetiva e uso da reserva de 20% |
| Acionamentos de jornada (alertas e bloqueios) | Eficácia da prevenção de fadiga |
| Percentual de parceiros formalizados | Prazo de 365 dias e risco fiscal |
| Arrecadação e uso do fundo por categoria | Saúde do fundo de 5% |
| Incidentes de segurança e tempo de resposta | Segurança e reputação |
| Líquido da plataforma contra custos fixos | Sustentabilidade financeira |

## 14. Riscos e mitigações

| Risco | Impacto | Mitigação sugerida |
|---|---|---|
| Menos de 30 corridas por motorista por dia | Receita abaixo do modelo; parceiros desistem | Validar no piloto; ajustar meta de frota; não crescer antes de medir |
| Fundo de 5% insuficiente para tantos usos | Sinistros sem cobertura; perda de confiança | Orçamento por categoria e reserva mínima (cap. 9) |
| MEI estoura o teto de faturamento | Parceiros bloqueados ou fora da lei | Novos tetos de 2027 e 2028 reduzem o risco; monitorar faturamento, alertar a 80% e aceitar outro CNPJ (cap. 6) |
| Regulação do trabalho por aplicativo muda (PLP 152/2025; Tema 1.291 do STF) | Retrabalho de regras e custos | Acompanhar a lei e a decisão do STF, e manter regras parametrizáveis |
| Segurança do passageiro de moto | Acidentes e processos | Cadastro rigoroso, equipamentos, seguro e validação jurídica |
| Taxas de pagamento e seguro não previstas | Margem menor que a calculada | Incluir no modelo antes da meta |
| Falha na integração com o VMob Pay | Corrida sem pagamento confirmado; saldo divergente | Contrato entre os sistemas, idempotência e conciliação |
| Concorrência de grandes plataformas | Dificuldade de atrair passageiros | Foco regional, suporte humano, 75% ao motorista, preço transparente |
| Tarifa dinâmica percebida como abusiva ou instável | Reclamações e perda de passageiros | Teto de R$ 1,75, aviso de alta demanda, sustentação do gatilho e auditoria de cada disparo |
| Falhas em API de mapa ou clima | Preço e rota incorretos | Plano de contingência e registro da fonte de cada leitura |
| Equipe de suporte pequena para o crescimento | Atendimento lento | Escalar suporte por cidade; Solara no primeiro atendimento |
| Fraude (corridas falsas, perfis duplicados) | Perda financeira e distorção das métricas | Validações cadastrais, detecção de padrões e bloqueio no backend |

## 15. Pontos em aberto e decisões pendentes

| # | Ponto em aberto | Cap. | Sugestão |
|---|---|---|---|
| 1 | Base do faturamento do MEI e do imposto de 16,33%, e efeito da reforma tributária (confirmar com contador) | 4 e 6 | Consultar contador antes do piloto |
| 2 | Como tratar quem ultrapassar o limite do MEI | 6 | Alertar a 80% e aceitar microempresa |
| 3 | Duração do piloto (30 ou 60 dias) e critérios de avanço | 2 | 60 dias, com os indicadores do cap. 2.3 |
| 4 | Valor e coberturas do seguro por corrida. Seguradora decidida em 27/11/2026: 88i, pay-per-use | 3 | Cotar com a 88i para o piloto |
| 5 | Tarifa mínima, cancelamento e no-show. Cancelamento e no-show decididos em 13/11/2026 (`docs/politica-cancelamento-estorno.md` do VMOB-PAY); falta a tarifa mínima | 3 | Definir antes do piloto |
| 6 | Faixa de horário: hora da solicitação ou do embarque | 3 | Hora da solicitação |
| 7 | Premiação: periodicidade, proporcional e critério de lucro | 3 e 9 | Meses completos; pagar só do saldo acima da reserva |
| 8 | Orçamento por categoria e reserva mínima do fundo | 9 | Criar antes do lançamento |
| 9 | Uso de parte da reserva para custos iniciais da empresa | 9 | Descartar, porque o fundo é anunciado como proteção dos parceiros; se adotado, regra escrita e transparente |
| 10 | Regras de borda da jornada (corrida em andamento, descanso fracionado, desconexão) e conflito entre a janela móvel e o descanso de 11 horas | 5 | Terminar a corrida e depois bloquear; mostrar o horário exato de liberação |
| 11 | Janela da média de notas e mínimo de avaliações. Reincidência, escada de medidas e defesa decididas em 25/11/2026 (cap. 8.3) | 8 | 100 corridas ou 90 dias; mínimo de 20 |
| 12 | Parceiro de guincho e regras de elegibilidade | 9 | Cotar na região |
| 13 | Segurança e regulação do passageiro de moto, e posição no app | 10 | Validação jurídica por cidade |
| 14 | Limite do seguro de cargas por pedido | 10 | Definir com a seguradora |
| 15 | Tarifa e contratos da Corporation; split; cancelamento; nota fiscal | 11 | Modelo A para trechos longos |
| 16 | Ordem das fases 3 e 4, entrada de cada cidade e cotas, incluindo Aparecida e Guaratinguetá | 2 | Decidir após o piloto |
| 17 | Provedor BaaS do VMob Pay, formas de pagamento do passageiro (Pix, cartão, dinheiro) e custo de transação. O meio de pagamento já foi decidido: VMob Pay. Modelo de tarifa decidido em 13/11/2026: percentual no Pix dos passageiros e fixa nos saques dos motoristas (`docs/decisoes.md` do VMOB-PAY). Provedor escolhido em 23/11/2026: Woovi. Falta quem paga a tarifa, a resposta da Woovi ao pedido de retirada do mínimo de R$ 0,50 por Pix, a tarifa da devolução e a liberação do envio de Pix para os saques | 4 e 12 | Incluir a tarifa da Woovi no modelo financeiro |
| 18 | Decidido: o domínio é vmob.online. Falta confirmar o subdomínio do VMob Pay | 12 | pay.vmob.online |
| 19 | Limite crítico do gatilho dinâmico por cidade e como calibrar | 3 | Calibrar com os dados do piloto |
| 20 | Parâmetros de Jacareí, Caçapava, Aparecida e Guaratinguetá e se o gatilho vale para a moto | 3 | Perfil de Taubaté até haver dados |
| 21 | Corrida intermunicipal: regras municipais e estaduais, retorno vazio e pedágio. Decidido em 02/12/2026: as corridas intermunicipais estão liberadas, e o motorista pega outra corrida na cidade de destino, se quiser (embarque na volta) | 3 | Validar com o jurídico; adicional intermunicipal |
| 22 | Madrugada (R$ 1,85) e pico por relógio continuam valendo junto do gatilho | 3 | Manter como interpretado |
| 23 | Novo foco da Corporation sem o Litoral Norte, e se as rotas de aeroporto continuam | 11 | Indústrias e polos de tecnologia do eixo da Dutra |
| 24 | Contrato entre VMob e VMob Pay: eventos, idempotência, valores em centavos e regra de arredondamento. Em R$ 57,50, a tabela do item 3.6 dá R$ 43,12 ao motorista; o arredondamento comum daria R$ 43,13 | 3 e 12 | Escrever antes do código; o VMob Pay precisa estar pronto antes do piloto |
| 25 | Como o fundo de 5% entra no split e no razão contábil, quem guarda o dinheiro e como ele é tributado | 3, 9 e 12 | Validar com jurídico e contador |
| 26 | Corrida em dinheiro: limite de saldo negativo, quando liberar, seguro e troco sem saldo | 3 | Definir antes do piloto |
| 27 | Aprovar ou não a proposta VMob Volta, com as decisões pendentes listadas nela | 1, 3 e 11 | Só medir km vazios no piloto, como a proposta já prevê |

### Levantados na revisão de novembro de 2026

Estes pontos vieram de uma revisão do PRD, e nenhum deles é decisão. Os cálculos usam as premissas do capítulo 4, mais as hipóteses indicadas em cada linha.

| # | Ponto em aberto | Cap. | Sugestão |
|---|---|---|---|
| 28 | Decidido em 13/11/2026: Pix antes da corrida, com segundo Pix no fim só para extras | 3 e 12 | Ver `docs/politica-cancelamento-estorno.md` do VMOB-PAY |
| 29 | Fluxo principal da corrida: estados, tempos limite e oferta ao motorista | 12 | Especificar antes do código |
| 30 | Recursos de segurança: SOS, compartilhamento de viagem, PIN de embarque e verificação facial. O único botão de emergência descrito é o do guincho | 1 e 13 | Definir o mínimo para o piloto |
| 31 | Demanda e aquisição de passageiros. O piloto supõe 3.000 corridas por dia: com 4 corridas por mês por passageiro (hipótese), são cerca de 22.500 passageiros ativos, 7% da população de Taubaté; com 500 motoristas na mesma cidade, 29% | 2 e 4 | Definir a verba dos canais do item 2.2; medir retenção, pedidos atendidos e custo de aquisição no item 2.3 |
| 32 | Sensibilidade financeira. Com 16,33% sobre o bruto, a margem por corrida cai de R$ 2,38 para R$ 0,52, o piloto perde cerca de R$ 23 mil por mês e R$ 1 milhão pede 2.734 motoristas, acima do teto. Os custos fixos são iguais em todos os cenários e não têm linha de marketing, e um posto de suporte 24x7 exige cerca de 4 pessoas | 4 e 9 | Resolver o ponto 1 e modelar custos por tamanho antes de fixar metas |
| 33 | Renda líquida do motorista. Com gasolina a R$ 6,40, 12 km/l e 35% de km vazio (hipóteses), 20 corridas por dia deixam cerca de R$ 2.950 por mês antes de carro, manutenção e INSS | 4 | Recrutar com o valor líquido |
| 34 | Exigência de MEI: a lei federal pede inscrição no INSS, não um CNPJ, e a reforma tributária criou o nanoempreendedor, com regra própria para motorista de aplicativo | 6 | Perguntar ao contador se a exigência ainda compensa |
| 35 | Escopo do piloto e tarifa dinâmica. A dinâmica rende R$ 0,68 a mais ao motorista em 6 km e não age no pico, já no teto de R$ 1,75 | 2 e 3 | Piloto só com app do passageiro, app do motorista e painel; tirar a dinâmica |
| 36 | Faixas de horário sem dia da semana (domingo às 7h é pico; sábado às 23h é fraco) e chuva, que sobe a corrida de 6 km de R$ 13,80 para R$ 19,80 | 3 | Revisar as faixas e a regra de leitura da chuva |
| 37 | Arquitetura: dono de cada regra (triggers, FastAPI ou n8n), banco por vertical ou banco único, bloqueios em tabela própria e como guardar a posição do motorista | 8 e 12 | Um banco no piloto, separado por schemas, com o VMob Pay à parte; não gravar cada posição no Postgres |
| 38 | Revisão jurídica: regras de controle diante do risco de vínculo (logout forçado, reciclagem compulsória, frota homologada) e reembolso de carga pago pelo fundo sem apólice, que pode configurar atividade de seguro | 5, 8, 9 e 10 | Consultar advogado antes do piloto |
| 39 | Tema escuro único sob sol forte | 12 | Testar com o celular no carro antes de fixar |

## 16. Histórico de decisões

| Tema | Antes | Agora |
|---|---|---|
| Divisão da receita | 80% motorista, 18% plataforma, 2% fundo; depois 75, 21,5 e 3,5 | 75% motorista, 20% plataforma, 5% fundo. O 82/18 de documentos do VMob Pay foi anulado em 7/11/2026 |
| Teto de motoristas | 2.200; depois 1.000 | 2.000 de carro e 500 motociclistas |
| Tarifa do carro por km | R$ 1,85 único | R$ 1,60 fraco, R$ 1,75 pico, R$ 1,85 madrugada |
| Gatilho por demanda | Só por faixa de horário | Também por densidade de chamadas, com parâmetros por cidade (R$ 1,60 sobe a R$ 1,75) |
| Tarifa da moto | Não definida | Passageiro nas mesmas faixas do carro; entrega R$ 1,60 fixo; minuto R$ 0,30 (R$ 0,50 na chuva) |
| Espera em paradas | Cobrança por minuto sem valor definido | R$ 0,35 por minuto a partir do 6º minuto |
| Express (moto) | Só entregas, sem passageiros | Entregas e passageiros |
| Fundo de 5% | Emergências, apoio jurídico e sinistros | Também guincho, seguro de cargas e premiação de R$ 600 |
| Corporation | Escopo e frota definidos, sem regra de contratação | Só empresas com CNPJ; fatura mensal consolidada; preço em definição |
| Formalização | 12 meses de CPF e depois MEI | Mantida |
| Área | Vale do Paraíba e Litoral Norte | Só sete cidades: Jacareí, São José dos Campos, Caçapava, Taubaté, Pindamonhangaba, Aparecida e Guaratinguetá (7/11/2026) |
| Pagamentos | Meio de pagamento e carteira a definir, no backend da VMob | VMob Pay próprio, com repositório e banco separados (6/11/2026) |
| Corrida em dinheiro | Não tratada | Motorista recebe 100% em mãos; débito de 25% no saldo (7/11/2026) |
| Domínio | A definir | vmob.online (7/11/2026) |
| Foco da Corporation | Voltada ao Litoral Norte | Novo foco em aberto (7/11/2026) |
| Aquisição de passageiros | Não tratada | Anúncios em redes sociais, cartazes em pontos de ônibus e, talvez, rádio; corrida pelo preço estipulado, sem desconto de lançamento (8/11/2026) |
| Logo e cores | V cinza claro e Mob laranja sobre verde-petróleo, sem arquivo de logo | Logo oficial em `axos-design/brand/logos/vmob-logo-oficial.jpg`; fundo azul-marinho `#0A1B44`, laranja da logo `#D9500A` e laranja de ação `#FF751F` no app, por contraste (12/11/2026) |
| Fundo do app | Azul-marinho da logo, `#0A1B44` | `#091C40`, escolhido pelo fundador depois de testar `#2C2C54`; é quase o marinho da logo (22/11/2026) |
| Layout das telas | Fundo marinho em toda a tela | Cabeçalho com a logo e rodapé com o botão no marinho; centro off-white no VMob (passageiro) e grafite no VMob Driver, para os apps ficarem bem distintos. Mapa do passageiro no estilo claro (23/11/2026) |
| Tipografia | Archivo | Inter em todo o sistema, tamanhos +2 px e pesos um nível acima (23/11/2026) |
| Laranja do botão | `#FF751F` com texto marinho | `#CC4D01` com texto branco: o `#D55101` pedido pelo fundador, fechado até passar no contraste AA; botões mais baixos (23/11/2026) |
| Cidades no sistema | Só Taubaté ativa, sem forma de liberar as outras | As sete cidades ficam prontas no sistema. A equipe (papel admin ou ops) libera ou bloqueia cada uma por um dispositivo interno (`public.set_city_active`), com motivo obrigatório na auditoria. Em cidade bloqueada o servidor recusa nova corrida e parceiro online; cadastro e aprovação de parceiros continuam. No piloto, só Taubaté liberada (22/11/2026) |
| Login no app | Não definido (o primeiro protótipo usava código por SMS) | E-mail com código de uso único, sem senha. SMS e WhatsApp descartados por custo e por exigirem provedor pago. O celular fica para o cadastro, como contato na corrida (22/11/2026). Em 23/11/2026 passou a **e-mail e senha** (mínimo 8 caracteres), porque o envio padrão do Supabase tem limite baixo por hora; só "Esqueci minha senha" manda e-mail. Antes do piloto, ligar um serviço de e-mail próprio |
| Layout e marca dos apps | Fundo marinho em toda a tela | Cabeçalho marinho com logo e menu; centro off-white no passageiro e grafite no motorista; botões laranja #CC4D01 com texto branco; Inter; favicons em círculo (marinho no passageiro, grafite no motorista) (23/11/2026) |
| Logo e fundos | Logo laranja; cabeçalho do motorista em grafite | Logos novas em verde e azul, uma por app; cabeçalho dos dois apps no azul da logo `#051642`; centro do motorista segue grafite; centro do passageiro em gelo `#E5EBF1`; botões dos apps e do painel no verde `#04D26E` com texto azul (22/12/2026) |
| Publicação | Não definida | Versão web no EasyPanel: vmob.online (passageiro) e motorista.vmob.online (motorista), do ramo main; página de teste em vmob.online/teste.html. Lojas (Play Store e App Store) depois do teste web (23/11/2026) |
| Cadastro do passageiro | Não definido | Nome, celular, data de nascimento e cidade onde mora, para segurança e apoio em incidentes (23/11/2026) |
| Descanso da jornada | 8 h contínuas depois das 12 h online | 11 h contínuas; o ciclo de 6 dias seguidos com 24 h de folga continua (22/11/2026) |
| Tarifa de chuva | Minuto R$ 0,85 (carro), sem automação | R$ 2,00 por km e R$ 0,70 por minuto, dia e madrugada; leitura automática do Open-Meteo a cada 10 minutos; chuva só com chance de 75% ou mais e 0,5 mm em 15 min (23 e 24/11/2026) |
| Valor por km do carro | Faixas de R$ 1,60 (fraco), R$ 1,75 (pico) e R$ 1,85 (madrugada) | Até 3 km, R$ 2,00; de 3 a 15 km, R$ 1,70; acima de 15 km, R$ 1,80 na corrida inteira; madrugada (0h às 5h), R$ 1,90 acima de 3 km (23/11/2026) |
| Pareamento de corridas | Só a cidade de cadastro do motorista (item 1.4) | Pela localização do motorista: embarque até 10 km, em qualquer cidade liberada; o cadastro aprovado basta (23/11/2026) |
| Folga semanal | Só a folga automática depois de 6 dias seguidos | O motorista escolhe um dia por semana (segunda a domingo) até segunda às 18h; sem escolha, terça ou quarta; mínimo de 30% trabalhando por dia em cada cidade (25/11/2026) |
| Regras de conduta | Gatilhos de alerta sem medidas definidas | Escada orientação, advertência, suspensão e exclusão; casos graves suspendem na hora; defesa de 7 dias; volta ao zero em 90 dias; decisão sempre de uma pessoa (25/11/2026) |
| Dados de motorista no painel | O painel do VMob Pay só trata de dinheiro | O painel mostra motoristas online, folgas e a ficha curta, entregues pela VMob; sem posição, celular nem documentos (25/11/2026) |
| Jornada no servidor | Regras de borda em aberto | Corrida que estoura as 12 h termina e o motorista sai do ar; janela de 24 h e descanso de 11 h valem juntas, com horário de liberação mostrado no app; folga depois de 6 dias seguidos com corrida (23/11/2026) |
| Backend | Supabase sem schema | Backend auditável para futura ISO/IEC 27001 e 27701: trilha somente inclusão com selo SHA-256, RLS e regras no banco, aplicado no projeto `perrnmuiqrgcsomsebzx` (12/11/2026) |
| Projeto Supabase | `ygijmtzipvsvdcbvurhg`, não reconhecido pelo fundador | Projeto novo, exclusivo da VMob: `perrnmuiqrgcsomsebzx` (12/11/2026) |
| Escopo dos repositórios | Design system com vários produtos da Axos | Só VMob e VMob Pay nos documentos e repositórios; a Solara segue como IA embutida na VMob (12/11/2026) |
| Banco do VMob Pay | Projeto ainda não criado | Projeto próprio do VMob Pay: `odwmcqttpaunmferkrlu`, vazio até a aprovação do modelo (13/11/2026) |
| Cancelamento e no-show | Em aberto | Grátis até 2 min após o aceite; depois, R$ 5,00. No-show após 10 min de espera: R$ 5,00 mais a espera. Motorista que cancela: devolução total ao passageiro. Pix antes da corrida. Taxas seguem 75/20/5. Em dinheiro, a taxa vai para a próxima corrida. Cartão pré-autoriza e captura no fim. Devolução de Pix automática e na hora. Pendência sem prazo: até pagar, só Pix ou cartão; o motorista recebe quando o passageiro paga (13/11/2026) |
| Estorno de cliente | Não tratado | Quem arca com a parte do motorista depende do motivo: culpa do motorista, ele devolve (saldo negativo descontado das próximas corridas); erro do sistema ou da empresa, a plataforma arca; motivo "outro", o financeiro decide com aprovação de duas pessoas. Os 20% e os 5% sempre voltam. Motivos e política de quando há estorno seguem em aberto (13/11/2026) |
| Painel do VMob Pay | Só "consulta do fundo" no painel administrativo | Painel operacional próprio, com sidebar e gráficos detalhados; fase 1 só para a equipe (13/11/2026) |
| Seguro por corrida | Seguradora em aberto | **88i**, na modalidade pay-per-use, com o custo dividido em três partes iguais (passageiro, motorista e empresa); valor e coberturas seguem em aberto (27/11/2026) |
| Painel operacional da VMob | Só o painel do VMob Pay | A VMob terá também um painel operacional, como o do Pay, a começar na semana de 30/11/2026; escopo, dados e acesso em aberto (27/11/2026) |
| Tarifa do provedor de pagamento | Não tratada | Modelo buscado: percentual no Pix recebido dos passageiros (sem valor mínimo, de preferência com teto) e fixa nos saques dos motoristas, num provedor só. Corrida acima de R$ 100,00 é rara, e abaixo disso o percentual sai mais barato. Quem paga a tarifa segue em aberto (13/11/2026) |
| Provedor de pagamento do VMob Pay | A escolher (Efí, Pagar.me, Asaas) | **Woovi**, numa conta só da empresa, pedindo a retirada do mínimo de R$ 0,50 por Pix; a divisão 75/20/5 fica no razão do Pay, nunca em transferências por corrida. Conta aberta em 24/11/2026 e aprovada em 01/12/2026, no mesmo dia do envio do cadastro da empresa. Em 01 e 02/12/2026 o Pay ligou o recebimento: avisos da Woovi (webhooks), criação das cobranças Pix a cada minuto e conciliação de hora em hora. Em 02/12/2026 o fundador conferiu com dinheiro real o Pix pago, o cancelamento grátis e o cancelamento com taxa (75/20/5 no razão). O teste mostrou que a Woovi ainda cobra o mínimo de R$ 0,50 por Pix e que a devolução precisa de saldo da empresa na Woovi (23/11/2026) |
| Integração VMob e VMob Pay | Contrato escrito, sistemas ainda separados | Seguem separados por enquanto; mais adiante se unem por API, pelo contrato (13/11/2026) |

## Anexos

### A. Glossário

| Termo | Significado |
|---|---|
| Split | Divisão automática do valor de cada corrida entre motorista, plataforma e fundo |
| Fundo de Segurança e Proteção | Reserva formada por 5% do faturamento, para proteção dos parceiros |
| Cadastrado e online | Cadastrado é o motorista aprovado; online é o que está disponível no momento. Cadastra-se 20% a mais |
| Faixa de horário | Pico, fraco ou madrugada, que define o valor do km |
| Tarifa dinâmica | Subida do km de R$ 1,60 para R$ 1,75 quando a densidade de chamadas passa do limite crítico da região |
| Praça aquecida | Região com demanda de chamadas acima do limite crítico |
| Preço fechado | Valor mostrado e aceito antes de a corrida começar |
| MEI | Microempreendedor Individual, regime de CNPJ simplificado com teto de faturamento anual |
| POD | Proof of Delivery: prova de entrega por código ou assinatura |
| KYC | Validação de identidade e regularidade de lojas e empresas antes do uso |
| OTTV | Sigla usada na regulação municipal para operadoras de transporte por aplicativo |
| Solara | Agente de IA da Axos Hub embutido no produto |
| Trigger | Regra automática no banco de dados que impede violações, como passar do teto de motoristas |
| Casamento de retorno | Ligação entre uma ida e uma volta no mesmo trecho para evitar quilometragem vazia |
| VMob Pay | Sistema financeiro próprio do ecossistema, separado do VMob, com repositório e banco próprios |
| BaaS | Banking as a Service: infraestrutura de uma instituição autorizada, usada pelo VMob Pay para contas e Pix |

### B. Documentos de origem

| Código | Tema |
|---|---|
| PRD-VALECAR-CRITICAL-001 | Regras de jornada e compliance fiscal |
| PRD-VALEMOTO-LOGISTICS-002 | Governança de entregas de terceiros |
| PRD-VALECAR-MULTI-STOP-003 | Múltiplas paradas e tolerância de espera |
| PRD-VALECAR-RATING-004 | Avaliação, tags e bloqueio de motorista |
| PRD Vale Car v2.0 (MVP Taubaté) | Estratégia de lançamento, split, tarifas e tecnologia |
| VMob: Modelo Estratégico | Ecossistema, Corporation e arquitetura |
| Revisão de out/2026 | Decisões da versão 3.0: tarifas por faixa, moto passageiro, fundo, espera e Corporation |
| PRD v3.0 (`VMob [atualizado].pdf`) | Versão anterior deste documento |
| Decisões de nov/2026 | Área, VMob Pay, divisão oficial, corrida em dinheiro e domínio |
| [docs/vmob-volta.md](vmob-volta.md) | Proposta VMob Volta, ainda sem aprovação |
| Repositório VMOB-PAY: `docs/ecossistema-financeiro.md` e `docs/gestao-dinheiro-fisico.md` | Plano do VMob Pay e regras da corrida em dinheiro |

Desde a versão 3.0, as denominações Vale Car e Vale Moto foram substituídas por VMob e VMob Express. Os códigos dos documentos de origem foram mantidos como referência.

### C. Mudanças da versão 3.0 para a 3.1

As contas do modelo financeiro e as tarifas não mudaram.

| Onde | O que mudou | Origem |
|---|---|---|
| Capa, como ler e resumo executivo | Versão, legenda dos quadros, área, pagamentos, domínio e alerta do MEI | Decisões; lei do MEI |
| 1.1, 1.2, 1.4 e 11.3 | Litoral Norte removido; sete cidades | Decisão |
| 1.3, 3.1, 12.1, 12.2, 12.3 e 12.6 | Carteira, split, saques e fundo passam ao VMob Pay; o n8n deixa o split | Decisão |
| 2.1 | Fases 3 e 4 refeitas para as sete cidades e a Corporation | Decisão; a ordem segue em aberto |
| 2.2 | Canais de aquisição de passageiros, preço sem desconto, regra dos pontos de ônibus e verba em aberto | Decisão; fato externo; revisão |
| 3.1 | Corrida paga em dinheiro | Decisão; documentos do VMob Pay |
| 3.5 | Parâmetros de Aparecida e Guaratinguetá; ARTESP e pedágio nos pontos em aberto | Decisão; revisão |
| 4.1 | Custo do VMob Pay citado como fora do modelo | Consequência da decisão |
| 4.5, 6.2 e 14 | Novos tetos do MEI | Lei sancionada em 21/10/2026 |
| 5.4 | Conflito entre a janela móvel e o descanso de 8 horas | Revisão |
| 5.5 | PLP 152/2025 e Tema 1.291 do STF | Fatos externos |
| 6.1 | Saque no VMob Pay; bloqueio a validar | Decisão; revisão |
| 10.6 | Disputa jurídica sobre passageiro em moto | Fatos externos |
| 11 | Novo foco da Corporation em aberto | Decisão |
| 12.1 | Domínio e projeto Supabase próprio | Decisão |
| 10 e 12.7 | Correções de texto: "desde a versão 3.0" e "raio de borda de 5 px", como nos tokens de design | Correção |
| 13.1 | Requisitos da Lei 13.640/2018; norma de Taubaté não localizada | Fatos externos; revisão |
| 14 | Regulação com PLP 152/2025 e STF; novo risco de integração com o VMob Pay | Fatos externos; consequência da decisão |
| 15, 16 e anexos | Pontos atualizados, pontos 23 a 39, histórico, glossário, documentos e fontes | Todas |

### D. Fontes consultadas em novembro de 2026

São reportagens, escritórios de advocacia e páginas oficiais. Elas não substituem advogado nem contador.

- **Novo teto do MEI:** [SBT News](https://sbtnews.sbt.com.br/noticia/politica/lula-sanciona-novo-teto-do-mei-e-perdao-de-dividas), [Seu Dinheiro](https://www.seudinheiro.com/2026/seu-negocio/saiu-do-papel-lula-sanciona-aumento-do-teto-do-mei-para-ate-r-140-mil-dobro-de-funcionarios-e-perdao-de-dividas/), [Brasil de Fato](https://brasildefato.com.br/2026/11/06/veja-o-que-muda-com-a-lei-sancionada-pelo-presidente-lula-pt-que-perdoa-dividas-de-meis-amplia-limite-de-faturamento-e-funcionarios)
- **Nanoempreendedor:** [Migalhas](https://www.migalhas.com.br/depeso/441417/rt-51-trabalhadores-por-apps-nanoempreendedores-e-tema-1-291-do-stf), [Reforma Tributária](https://www.reformatributaria.com/congresso/reforma-tributaria-muda-receita-bruta-de-motoristas-de-aplicativo/)
- **PLP 152/2025:** [Poder360](https://www.poder360.com.br/poder-congresso/relator-atende-pt-e-cancela-votacao-do-pl-de-motoristas-de-app/), [Quero Bolsa](https://querobolsa.com.br/revista/o-que-e-o-pl-152), [SpaceMoney](https://www.spacemoney.com.br/noticias/plp-152-2025-regulamentacao-apps-trava-camara/)
- **Tema 1.291 do STF:** [notícia do STF](https://noticias.stf.jus.br/postsnoticias/a-pedido-da-dpu-e-do-mpt-stf-retira-de-pauta-julgamento-sobre-relacoes-de-trabalho-em-plataformas-digitais/), [Barbieri Advogados](https://www.barbieriadvogados.com/uberizacao-vinculo-empregaticio/)
- **Lei 13.640/2018:** [texto na Câmara dos Deputados](https://www2.camara.leg.br/legin/fed/lei/2018/lei-13640-26-marco-2018-786385-publicacaooriginal-155125-pl.html)
- **Passageiro em moto:** [Correio da Manhã](https://www.correiodamanha.com.br/nacional/sao-paulo/2026/10/327009-stf-rejeita-recurso-da-uber-e-mantem-suspensao-de-mototaxi-por-aplicativo-em-sp.html), [Conjur](https://www.conjur.com.br/?p=871666), [Lei 4.925/2014 de Taubaté](https://taubate.sp.gov.br/anexos/leis/2014/4925%20SERVICOS%20DE%20MOTOTAXI.pdf)
- **Pedágio:** [Motiva RioSP](https://rodovias.motiva.com.br/riosp/noticias/2026/agosto/pedagios-da-via-dutra-e-da-rio-santos-terao-novos-valores-a-part/)
- **Transporte intermunicipal:** [Diário do Transporte](https://diariodotransporte.com.br/2021/03/04/tjsp-nega-recurso-de-parceira-da-buser-que-tentava-impedir-artesp-de-autuar-onibus-intermediados-por-aplicativo/), [ABC do ABC](https://abcdoabc.com.br/artesp-autua-veiculos-em-operacao-articulada-de-fiscalizacao-do-transporte-intermunicipal/)
- **Pontos de ônibus em Taubaté:** [Lei 5.352/2017](https://taubate.sp.gov.br/anexos/leis/2017/5352.pdf), [Decreto 14.392/2018](https://taubate.sp.gov.br/anexos/decretos/2018/14392%20REGULAMENTA%20LEI%205352-17.pdf)
- **População:** [IBGE, estimativas de 2025](https://ftp.ibge.gov.br/Estimativas_de_Populacao/Estimativas_2025/POP2025_20260828.pdf)
- **Gasolina:** [ANP, síntese semanal de julho de 2026](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/arq-sintese-semanal/2026/sintese-precos-30.pdf)
