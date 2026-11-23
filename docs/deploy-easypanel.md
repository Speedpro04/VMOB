# Publicação no EasyPanel

Versão web dos dois apps, do mesmo repositório e do mesmo `deploy/Dockerfile`.

| App | Serviço no EasyPanel | APP | Domínio |
|---|---|---|---|
| Passageiro (VMob) | `vmob-passageiro` | `vmob` | `vmob.online` e `www.vmob.online` |
| Motorista (VMob Driver) | `vmob-motorista` | `vmob-driver` | `motorista.vmob.online` |

## 1. DNS (onde o domínio vmob.online foi comprado)

Registros do tipo **A** apontando para o IP do servidor do EasyPanel:

| Nome | Tipo | Valor |
|---|---|---|
| `@` | A | IP do servidor |
| `www` | A | IP do servidor |
| `motorista` | A | IP do servidor |

## 2. EasyPanel: um projeto, dois serviços

Crie o projeto `vmob` e, dentro dele, dois serviços do tipo **App**. Em cada um:

1. **Source:** GitHub, repositório `Speedpro04/VMOB`, branch `feat/apps-expo` (ou `main` depois do merge).
2. **Build:** tipo **Dockerfile**, caminho `deploy/Dockerfile`.
3. **Build arguments** (todas são públicas e vão para o navegador):
   - `APP` = `vmob` no passageiro, `vmob-driver` no motorista
   - `EXPO_PUBLIC_SUPABASE_URL` = URL do projeto `perrnmuiqrgcsomsebzx`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = a chave `sb_publishable_...`
   - `EXPO_PUBLIC_MAPBOX_TOKEN` = o token `pk....`
   Nunca coloque a chave `sb_secret_`.
4. **Domains:** o domínio da tabela acima, porta **80**, HTTPS ligado.
5. **Deploy.**

## 3. Supabase (Authentication > URL Configuration)

- **Site URL:** `https://vmob.online`
- **Redirect URLs:** `https://vmob.online`, `https://www.vmob.online`, `https://motorista.vmob.online`
  (mantenha os `http://localhost:...` para os testes)

Sem isso, o link de login do e-mail não volta para o app publicado.

## 4. Mapbox (opcional, recomendado)

Em account.mapbox.com > Tokens, restrinja o token público às URLs `https://vmob.online`,
`https://www.vmob.online`, `https://motorista.vmob.online` e `http://localhost`.

## Atualizar

Cada push na branch do serviço pode publicar sozinho (Auto Deploy no EasyPanel) ou pelo botão Deploy.
