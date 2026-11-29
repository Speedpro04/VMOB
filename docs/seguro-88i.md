# Seguro por corrida: integração com a 88i

PRD 3.2. Decidido em 27/11/2026: seguradora **88i**, modalidade **pay-per-use**, custo dividido
em três partes iguais (passageiro, motorista e empresa).

Em aberto no PRD: valor por corrida, coberturas da apólice (inclusive se atende ao seguro APP da
Lei 13.640/2018) e a forma de integração. Por isso nada aqui usa endereço de API ou campo da 88i.

## O que já está pronto (migration `20261129000300_seguro_88i`)

| Peça | O que faz |
|---|---|
| `public.insurance_config` | Uma linha: integração ligada ou não e ambiente (`sandbox` ou `producao`). Só admin muda. |
| `public.insurance_events` | Fila de saída por corrida. O banco grava sozinho: `inicio` no embarque, `fim` na conclusão e `interrompida` no cancelamento com passageiro a bordo. |
| Integração desligada | O evento nasce `sem_integracao`: a corrida rodou sem seguro emitido. Nada é enviado depois, porque não existe seguro retroativo. O painel mostra quantas foram. |
| `public.seguro_pegar_eventos(limite)` | Só `service_role`. Entrega os pendentes com os dados da corrida e marca como `enviando`. Dois robôs nunca pegam o mesmo evento; um envio preso há 10 min volta para a fila. |
| `public.seguro_registrar_resultado(...)` | Só `service_role`. Grava o retorno da 88i (identificador da apólice, prêmio informado, resposta). Erro volta para a fila até 5 tentativas; depois fica `erro`. |
| `public.seguro_reenviar_erros()` | Ops ou admin devolve os eventos com erro para a fila, depois de corrigir a causa. Também pelo botão "Tentar de novo" no painel. |
| Painel, aba Seguro | Estado da integração, corridas sem seguro emitido, enviados, fila e últimos erros. |

Dinheiro não fica aqui: a cobrança do prêmio, a divisão em três e o desconto no repasse do
motorista são do **VMob Pay**, pelo contrato. O prêmio que a 88i devolver fica só para conferência.

## O que pedir à 88i

1. Documentação da API do pay-per-use e acesso ao ambiente de teste (sandbox).
2. Credenciais de teste e de produção.
3. Quais dados de cada corrida e de cada pessoa a apólice exige (CPF do passageiro? do motorista?
   placa? trajeto?). Dado pessoal novo precisa de base legal e entra em `audit.sensitive_columns`.
4. Em que momento a cobertura começa: no aceite (motorista indo buscar) ou no embarque. Hoje o
   início é o **embarque**; se for no aceite, muda só o gatilho `private.evento_do_seguro`.
5. Valor por corrida e as coberturas, inclusive o APP exigido pela Lei 13.640/2018.
6. Como a 88i cobra (fatura mensal, por corrida) e o que devolve na emissão.

## Passo a passo para ligar

1. Com a documentação em mãos, escrever a Edge Function `seguro-88i` que:
   - chama `seguro_pegar_eventos(20)` com a chave `service_role`;
   - envia cada evento à 88i;
   - chama `seguro_registrar_resultado` com o resultado de cada um.
2. Guardar as credenciais da 88i como **secrets** da Edge Function (Supabase > Edge Functions >
   Secrets). Nunca no app, no painel nem no repositório.
3. Agendar a função a cada minuto (pg_cron + pg_net, como a leitura do clima).
4. Ligar em teste:
   ```sql
   update public.insurance_config set enabled = true, environment = 'sandbox';
   ```
5. Conferir na aba Seguro do painel: enviados subindo e nenhum erro.
6. Ir para produção:
   ```sql
   update public.insurance_config set environment = 'producao';
   ```
