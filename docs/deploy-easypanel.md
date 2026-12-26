# Publicação no EasyPanel

Versão web dos dois apps e do painel operacional interno, do mesmo repositório e do mesmo `deploy/Dockerfile`.

| App | Serviço no EasyPanel | APP | Domínio |
|---|---|---|---|
| Passageiro (VMob) | `vmob-passageiro` | `vmob` | `vmob.online` e `www.vmob.online` |
| Motorista (VMob Driver) | `vmob-motorista` | `vmob-driver` | `motorista.vmob.online` |
| Painel operacional (interno) | `vmob-painel` | `vmob-painel` | `painel-operacional.vmob.online` |

## 1. DNS (onde o domínio vmob.online foi comprado)

Registros do tipo **A** apontando para o IP do servidor do EasyPanel:

| Nome | Tipo | Valor |
|---|---|---|
| `@` | A | IP do servidor |
| `www` | A | IP do servidor |
| `motorista` | A | IP do servidor |
| `painel-operacional` | A | IP do servidor |

## 2. EasyPanel: um projeto, um serviço por app

Crie o projeto `vmob` e, dentro dele, um serviço do tipo **App** para cada linha da tabela. Em cada um:

1. **Source:** GitHub, repositório `Speedpro04/VMOB`, branch `feat/apps-expo` (ou `main` depois do merge).
2. **Build:** tipo **Dockerfile**, caminho `deploy/Dockerfile`.
3. **Build arguments** (todas são públicas e vão para o navegador):
   - `APP` = `vmob` no passageiro, `vmob-driver` no motorista, `vmob-painel` no painel
   - `EXPO_PUBLIC_SUPABASE_URL` = URL do projeto `perrnmuiqrgcsomsebzx`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = a chave `sb_publishable_...`
   - `EXPO_PUBLIC_MAPBOX_TOKEN` = o token `pk....`
   Nunca coloque a chave `sb_secret_`.
4. **Domains:** o domínio da tabela acima, porta **80**, HTTPS ligado.
5. **Deploy.**

### Painel: senha extra (obrigatória)

O painel pede usuário e senha no navegador antes de abrir qualquer tela. Sem essas duas
variáveis o contêiner **não sobe** (falha fechado, nunca abre sem senha). No serviço
`vmob-painel`, em **Environment** (não em Build arguments):

- `PAINEL_USUARIO` = um nome de usuário só da equipe
- `PAINEL_SENHA` = senha com pelo menos 12 caracteres, sem o caractere cifrão (o EasyPanel pode tratá-lo como variável)

O servidor cifra a senha ao subir (bcrypt, `caddy hash-password`) e esquece a original.
Depois dela vem o login normal do painel, que só aceita quem tem papel ativo em
`public.staff`. O painel usa o mesmo `EXPO_PUBLIC_MAPBOX_TOKEN` dos apps (aba Mapa ao vivo) e não precisa de Redirect URL no Supabase.
Para trocar a senha: mude `PAINEL_SENHA` e clique em Deploy.

## 3. Supabase (Authentication > URL Configuration)

- **Site URL:** `https://vmob.online`
- **Redirect URLs:** `https://vmob.online`, `https://www.vmob.online`, `https://motorista.vmob.online`
  (mantenha os `http://localhost:...` para os testes)

Sem isso, o link de login do e-mail não volta para o app publicado.

## 4. Mapbox (opcional, recomendado)

Em account.mapbox.com > Tokens, restrinja o token público às URLs `https://vmob.online`,
`https://www.vmob.online`, `https://motorista.vmob.online`, `https://painel-operacional.vmob.online` e `http://localhost`.

## Atualizar

Cada push na branch do serviço pode publicar sozinho (Auto Deploy no EasyPanel) ou pelo botão Deploy.
Mudança em `packages/` vale para os dois apps: publique os dois serviços, o do passageiro e o do motorista.
O valor de `APP` é o nome da pasta em `apps/` (`vmob` ou `vmob-driver`), não o nome do serviço no EasyPanel.

Quem está com o app aberto na hora do deploy não precisa fazer nada: ao voltar para a aba, o app confere a
versão publicada e recarrega sozinho. Para conferir se a versão nova entrou, compare a data do cabeçalho
`Last-Modified` da página: é a hora em que o EasyPanel montou o app.
