# Backend auditável e preparação para ISO

Versão 1, 12/11/2026. Base: `supabase/migrations/` e `supabase/tests/run.mjs`.

## O que a certificação cobre

A ISO/IEC 27001 não certifica um código. Ela certifica o **sistema de gestão de segurança da informação (SGSI)** da empresa: políticas, riscos, pessoas, fornecedores e controles técnicos, com evidência de que tudo funciona ao longo do tempo. O backend fornece a parte técnica e as evidências. O resto é processo e documento da empresa, listado no fim deste arquivo.

Normas que fazem sentido para a VMob:

| Norma | Para quê | Prioridade |
|---|---|---|
| ISO/IEC 27001:2022 | Segurança da informação (SGSI) | Primeira |
| ISO/IEC 27701 | Privacidade, extensão da 27001; conversa direto com a LGPD | Junto com a 27001 |
| ISO 39001 | Gestão de segurança viária; casa com as regras de jornada e fadiga do PRD | Depois, diferencial de marca |
| ISO 9001 | Qualidade e atendimento | Opcional |

## Como o backend foi montado

| Decisão | Onde | Por que ajuda na auditoria |
|---|---|---|
| Toda mudança no banco por migration versionada no git | `supabase/migrations/` | Histórico de quem mudou o quê e quando (controle de mudanças) |
| Trilha de auditoria em cada tabela de negócio | `audit.capture()` e `audit.enable()` | Registra quem, quando, de onde, antes, depois e motivo |
| Log somente inclusão | triggers `protect_log_*` | Nem o dono da tabela edita ou apaga pelo caminho normal |
| Corrente de hash SHA-256 | `audit.seal()`, a cada minuto via `pg_cron` | Qualquer edição ou remoção posterior é detectada |
| Verificação de integridade | `audit.verify_chain()` | O auditor roda e recebe a lista de problemas; vazia = íntegra |
| Checkpoints para fora do banco | `audit.checkpoints` | Impede que um superusuário reescreva a corrente inteira sem ser notado (exportação ainda pendente) |
| Dado pessoal mascarado no log | `audit.sensitive_columns` | O log prova que o CPF mudou sem guardar o CPF (LGPD, minimização) |
| Relógio do servidor | `clock_timestamp()` e trigger em `shift_events` | O horário do celular nunca vale para jornada nem para log |
| Papéis da equipe com revogação, sem apagar | `public.staff` | Acesso por função, histórico de concessões |
| Perfil de auditor só leitura | papel `vmob_auditor` | O auditor externo lê e verifica sem poder alterar |
| RLS em todas as tabelas, privilégio mínimo por coluna | migration de domínio | O app cliente só lê o que é dele e só altera nome e telefone |
| Regras críticas no banco | teto de motoristas, preço fechado, transições de corrida | A regra vale mesmo se o app ou a API tiverem bug |
| Corridas, avaliações e jornada sem DELETE | triggers `*_no_delete` e `*_append_only` | Registro de negócio não some |
| Testes automatizados das garantias | `supabase/tests/run.mjs` | Evidência repetível de que os controles funcionam |

### Como registrar o motivo de uma ação

O backend (FastAPI ou n8n) informa o motivo antes de alterar dados em nome da equipe:

```sql
select set_config('vmob.audit_reason', 'chamado 4821: troca de telefone', true);
select set_config('vmob.request_id', '<id da requisição>', true);
```

Eventos que não são mudança de tabela, como acesso do suporte a um perfil, exportação de dados ou login recusado, entram por `audit.log_event('nome_do_evento', '{"detalhe": 1}', '<id do titular>')`.

### Como o auditor verifica

```sql
set role vmob_auditor;
select * from audit.verify_chain();         -- vazio = íntegro
select * from audit.log where record_id = '<id>' order by id;
```

## Mapa de controles ISO/IEC 27001:2022 (Anexo A)

Situação: **feito** no código, **parcial** (código pronto, falta processo ou configuração), **pendente**.

| Controle | Tema | Situação | Evidência ou o que falta |
|---|---|---|---|
| 5.15 | Controle de acesso | Feito | RLS e grants por coluna; testes de RLS |
| 5.18 | Direitos de acesso | Parcial | `public.staff` com `granted_by` e `revoked_at`; falta revisão trimestral documentada |
| 5.28 | Coleta de evidências | Feito | Log encadeado e `verify_chain()` |
| 5.33 | Proteção de registros | Parcial | Log imutável; falta exportar checkpoints para armazenamento WORM |
| 5.34 | Privacidade e PII | Parcial | Mascaramento no log; falta inventário de dados, base legal e prazo de retenção por tabela |
| 8.2 | Acesso privilegiado | Parcial | `service_role` só no backend; falta MFA obrigatório no painel do Supabase e lista nominal de quem tem acesso |
| 8.3 | Restrição de acesso à informação | Feito | Schema `audit` fechado para app e `service_role` |
| 8.5 | Autenticação segura | Pendente | Configurar no Supabase Auth: senha forte, MFA para equipe, limite de tentativas |
| 8.9 | Gestão de configuração | Parcial | Migrations versionadas; falta `config.toml` versionado (a CLI travou nesta máquina) |
| 8.13 | Backup | Pendente | Ativar PITR no Supabase e testar restauração com registro |
| 8.15 | Registro de eventos | Feito | `audit.log` com ator, IP, request id e motivo |
| 8.16 | Monitoramento | Pendente | Alertas para `verify_chain()` não vazio, selo parado e picos de erro de permissão |
| 8.17 | Sincronização de relógio | Feito | Relógio único do servidor de banco |
| 8.24 | Criptografia | Parcial | Hash SHA-256 no log; TLS e criptografia em repouso vêm do Supabase; falta política de chaves |
| 8.25 a 8.29 | Desenvolvimento seguro e testes | Parcial | Testes no CI; falta revisão obrigatória de PR e análise de dependências |
| 8.32 | Gestão de mudanças | Parcial | Migrations e CI; falta regra de que produção só muda por migration aprovada |
| 5.19 a 5.23 | Fornecedores e nuvem | Pendente | Pedir os relatórios de conformidade do Supabase, do Mapbox e do provedor do VMob Pay |

## Retenção

| Registro | Prazo sugerido | Base |
|---|---|---|
| Registros de acesso à aplicação (IP, data e hora) | Mínimo de 6 meses | Marco Civil da Internet, Lei 12.965/2014, art. 15 |
| `audit.log` de negócio | 5 anos, a validar com o jurídico | Prazo prescricional e disputas de corrida |

> **EM ABERTO.** Os prazos precisam do jurídico. Quando passarem a valer, o `audit.log` deve ser particionado por mês para arquivar partições antigas sem quebrar a corrente (o checkpoint da última linha arquivada vira o ponto de partida de `verify_chain`).

## O que falta, fora do código

1. Definir o escopo do SGSI (sugestão: app VMob, backend e operação do piloto de Taubaté).
2. Política de segurança da informação e de privacidade, aprovadas pela direção.
3. Análise de riscos e Declaração de Aplicabilidade (SoA), usando a tabela acima como ponto de partida.
4. Nomear o encarregado de dados (DPO), papel `dpo` já previsto em `public.staff`.
5. Exportar `audit.checkpoints` todo dia para armazenamento imutável (por exemplo, bucket com bloqueio de objeto) e marcar `exported_at`.
6. Ativar PITR, MFA da equipe e alertas.
7. Auditoria interna, análise crítica pela direção e só então a auditoria de certificação (estágio 1 e estágio 2).

## Rodar os testes

```bash
cd supabase/tests && npm install && npm test
```

Os testes rodam num Postgres embutido (PGlite), sem Docker, com um esboço mínimo do Supabase (papéis e `auth.uid()`). Eles não substituem um teste no projeto real: `pg_cron` não existe no PGlite, então o agendamento do selo só é verificado depois de aplicar as migrations no Supabase.
